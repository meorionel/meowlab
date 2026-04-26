import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { RoomService } from "../modules/rooms/room.service";
import { verifyToken } from "../shared/auth";
import { AppError } from "../shared/errors";
import { RoomWebSocketHub } from "./room-ws-hub";

const wsQuerySchema = z.object({
	token: z.string().min(1),
	roomId: z.string().uuid(),
});

const clientMessageSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("cat_move"),
		payload: z.object({
			x: z.coerce.number().int().min(0).max(10000),
			y: z.coerce.number().int().min(0).max(10000),
		}),
	}),
]);

type WsMeta = {
	userId: string;
	roomId: string;
};

const wsMeta = new WeakMap<object, WsMeta>();

export function createRoomWs(jwtSecret: string, hub: RoomWebSocketHub) {
	const roomService = new RoomService();

	return new Elysia().use(jwt({ name: "jwt", secret: jwtSecret })).ws("/ws/room", {
		async open(ws) {
			try {
				const query = wsQuerySchema.parse(ws.data.query);
				const auth = await verifyToken(ws.data.jwt, query.token);
				const result = await roomService.joinRoom(auth.userId, query.roomId);

				wsMeta.set(ws, {
					userId: auth.userId,
					roomId: result.roomState.roomId,
				});
				hub.add(ws, {
					userId: auth.userId,
					roomId: result.roomState.roomId,
				});

				if (result.previousRoomId && result.previousRoomId !== result.roomState.roomId) {
					await hub.broadcastRoomState(await roomService.getRoomState(result.previousRoomId));
				}

				await hub.broadcastRoomState(result.roomState);
			} catch (error) {
				closeWithError(ws, error);
			}
		},
		async message(ws, rawMessage) {
			try {
				const meta = wsMeta.get(ws);

				if (!meta) {
					throw new AppError(401, "UNAUTHORIZED", "WebSocket is not joined");
				}

				const message = clientMessageSchema.parse(parseWsMessage(rawMessage));

				if (message.type === "cat_move") {
					const roomState = await roomService.moveCat({
						userId: meta.userId,
						roomId: meta.roomId,
						x: message.payload.x,
						y: message.payload.y,
					});

					await hub.broadcastRoomState(roomState);
				}
			} catch (error) {
				closeWithError(ws, error);
			}
		},
		close(ws) {
			wsMeta.delete(ws);
			hub.remove(ws);
		},
	});
}

function parseWsMessage(rawMessage: unknown) {
	if (typeof rawMessage !== "string") {
		return rawMessage;
	}

	return JSON.parse(rawMessage);
}

function closeWithError(ws: { send(data: string): unknown; close(): void }, error: unknown) {
	const message = error instanceof Error ? error.message : "Unexpected WebSocket error";

	ws.send(
		JSON.stringify({
			type: "error",
			payload: { message },
		}),
	);
	ws.close();
}
