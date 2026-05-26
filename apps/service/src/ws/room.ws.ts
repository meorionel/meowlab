import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { RoomService } from "../modules/rooms/room.service";
import { verifyToken } from "../shared/auth";
import { AppError } from "../shared/errors";
import { broadcastRoomIfExistsAndCleanup, broadcastRoomStateAndCleanup, cleanupRemovedConnections, leaveRoomAndBroadcast } from "./room-presence";
import { RoomWebSocketHub } from "./room-ws-hub";

const PRESENCE_HEARTBEAT_TIMEOUT_MS = 10_000;
const PRESENCE_SWEEP_INTERVAL_MS = 3_000;

const wsQuerySchema = z.object({
	token: z.string().min(1),
	roomId: z.string().uuid(),
});

const clientMessageSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("presence_ping"),
	}),
	z.object({
		type: z.literal("cat_move"),
		payload: z.object({
			x: z.coerce.number().int().min(0).max(10000),
			y: z.coerce.number().int().min(0).max(10000),
		}),
	}),
	z.object({
		type: z.literal("cat_jump"),
	}),
	z.object({
		type: z.literal("pomodoro_start"),
		payload: z.object({
			durationMinutes: z.coerce.number().int().min(1).max(200),
		}),
	}),
	z.object({
		type: z.literal("pomodoro_stop"),
	}),
]);

type WsMeta = {
	userId: string;
	roomId: string;
};

type RoomWsData = {
	roomConnectionId?: string;
	roomMeta?: WsMeta;
};

export function createRoomWs(jwtSecret: string, hub: RoomWebSocketHub) {
	const roomService = new RoomService(hub);
	setInterval(() => {
		const removedConnections = hub.sweepStaleConnections(Date.now() - PRESENCE_HEARTBEAT_TIMEOUT_MS);

		if (removedConnections.length > 0) {
			void cleanupRemovedConnections(hub, roomService, removedConnections);
		}
	}, PRESENCE_SWEEP_INTERVAL_MS);

	return new Elysia().use(jwt({ name: "jwt", secret: jwtSecret })).ws("/ws/room", {
		async open(ws) {
			try {
				const query = wsQuerySchema.parse(ws.data.query);
				const auth = await verifyToken(ws.data.jwt, query.token);
				const result = await roomService.joinRoom(auth.userId, query.roomId);
				const connectionId = crypto.randomUUID();
				const meta = {
					userId: auth.userId,
					roomId: result.roomState.roomId,
				};

				setRoomWsData(ws, { roomConnectionId: connectionId, roomMeta: meta });
				const removedConnections = hub.add(connectionId, ws, meta);
				if (removedConnections.length > 0) {
					await cleanupRemovedConnections(hub, roomService, removedConnections);
				}

				if (result.previousRoomId && result.previousRoomId !== result.roomState.roomId) {
					await broadcastRoomIfExistsAndCleanup(hub, roomService, result.previousRoomId);
				}

				await broadcastRoomStateAndCleanup(hub, roomService, result.roomState);

				const existingTimer = hub.getPomodoroTimer(auth.userId);
				if (existingTimer) {
					const elapsed = Math.floor((Date.now() - existingTimer.startedAt) / 1000);
					const totalSeconds = existingTimer.durationMinutes * 60;
					const remainingSeconds = Math.max(0, totalSeconds - elapsed);
					void hub.broadcastPomodoroTimer(auth.userId, result.roomState.roomId, remainingSeconds, totalSeconds);
				}
			} catch (error) {
				closeWithError(ws, error);
			}
		},
		async message(ws, rawMessage) {
			try {
				const data = getRoomWsData(ws);
				const meta = data.roomMeta;

				if (!meta) {
					return;
				}

				const message = clientMessageSchema.parse(parseWsMessage(rawMessage));
				if (data.roomConnectionId) {
					if (!hub.touch(data.roomConnectionId)) {
						return;
					}
				}

				if (message.type === "presence_ping") {
					return;
				}

				if (message.type === "cat_move") {
					const roomState = await roomService.moveCat({
						userId: meta.userId,
						roomId: meta.roomId,
						x: message.payload.x,
						y: message.payload.y,
					});

					await broadcastRoomStateAndCleanup(hub, roomService, roomState);
				}

				if (message.type === "cat_jump") {
					const removedConnections = await hub.broadcastCatJump(meta.roomId, meta.userId, data.roomConnectionId);
					if (removedConnections.length > 0) {
						await cleanupRemovedConnections(hub, roomService, removedConnections);
					}
				}

				if (message.type === "pomodoro_start") {
					hub.clearPomodoroTimer(meta.userId);

					const durationMinutes = message.payload.durationMinutes;
					const durationMS = durationMinutes * 60 * 1000;
					const startedAt = Date.now();
					const endTime = startedAt + durationMS;
					const totalSeconds = durationMinutes * 60;

					const completeTimer = () => {
						if (!hub.getPomodoroTimer(meta.userId)) {
							return; // already cleaned up by the other path
						}
						void hub.broadcastPomodoroComplete(meta.roomId, meta.userId);
						hub.clearPomodoroTimer(meta.userId);
					};

					const syncInterval = setInterval(() => {
						if (!hub.getPomodoroTimer(meta.userId)) {
							return; // timer was already completed or stopped
						}
						const elapsed = Math.floor((Date.now() - startedAt) / 1000);
						const remainingSeconds = Math.max(0, totalSeconds - elapsed);

						if (remainingSeconds <= 0) {
							completeTimer();
							return;
						}

						void hub.broadcastPomodoroTimer(meta.userId, meta.roomId, remainingSeconds, totalSeconds);
					}, 60_000);

					const completionTimeout = setTimeout(completeTimer, durationMS);

					hub.setPomodoroTimer({
						userId: meta.userId,
						roomId: meta.roomId,
						endTime,
						durationMinutes,
						startedAt,
						syncInterval,
						completionTimeout,
					});

					void hub.broadcastPomodoroTimer(meta.userId, meta.roomId, totalSeconds, totalSeconds);
				}

				if (message.type === "pomodoro_stop") {
					if (hub.clearPomodoroTimer(meta.userId)) {
						void hub.broadcastPomodoroStop(meta.roomId, meta.userId);
					}
				}
			} catch (error) {
				handleMessageError(ws, error);
			}
		},
		async close(ws) {
			const data = getRoomWsData(ws);
			clearRoomWsData(ws);

			const removedMeta = (data.roomConnectionId ? hub.remove(data.roomConnectionId) : null) ?? data.roomMeta;
			if (!removedMeta || hub.hasUserRoomConnection(removedMeta.userId, removedMeta.roomId)) {
				return;
			}

			await leaveRoomAndBroadcast(hub, roomService, removedMeta);
		},
	});
}

function getRoomWsData(ws: { data: unknown }): RoomWsData {
	return ws.data as RoomWsData;
}

function setRoomWsData(ws: { data: unknown }, data: Required<RoomWsData>) {
	Object.assign(ws.data as RoomWsData, data);
}

function clearRoomWsData(ws: { data: unknown }) {
	const data = getRoomWsData(ws);
	delete data.roomConnectionId;
	delete data.roomMeta;
}

function parseWsMessage(rawMessage: unknown) {
	if (typeof rawMessage !== "string") {
		if (rawMessage instanceof ArrayBuffer) {
			return JSON.parse(new TextDecoder().decode(rawMessage));
		}

		if (ArrayBuffer.isView(rawMessage)) {
			return JSON.parse(new TextDecoder().decode(rawMessage as Uint8Array<ArrayBuffer>));
		}

		return rawMessage;
	}

	return JSON.parse(rawMessage);
}

function handleMessageError(ws: { send(data: string): unknown; close(): void }, error: unknown) {
	sendError(ws, error);

	if (error instanceof AppError && (error.statusCode === 401 || error.statusCode === 404)) {
		ws.close();
	}
}

function closeWithError(ws: { send(data: string): unknown; close(): void }, error: unknown) {
	sendError(ws, error);
	ws.close();
}

function sendError(ws: { send(data: string): unknown }, error: unknown) {
	const message = error instanceof Error ? error.message : "Unexpected WebSocket error";

	try {
		ws.send(
			JSON.stringify({
				type: "error",
				payload: { message },
			}),
		);
	} catch {
		// The socket is already gone; the close handler will finish cleanup if needed.
	}
}
