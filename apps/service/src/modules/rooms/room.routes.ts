import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { requireAuth } from "../../shared/auth";
import { broadcastRoomIfExistsAndCleanup, broadcastRoomStateAndCleanup } from "../../ws/room-presence";
import { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { RoomService } from "./room.service";

const roomIdParamsSchema = z.object({
	roomId: z.string().uuid(),
});

export function createRoomRoutes(jwtSecret: string, hub: RoomWebSocketHub) {
	const roomService = new RoomService(hub);

	return new Elysia()
		.use(jwt({ name: "jwt", secret: jwtSecret }))
		.get("/me", async ({ headers, jwt }) => {
			const auth = await requireAuth(headers, jwt);
			return roomService.getMe(auth.userId);
		})
		.group("/rooms", (app) =>
			app
				.get("/", async ({ headers, jwt }) => {
					const auth = await requireAuth(headers, jwt);
					return roomService.listRooms(auth.userId);
				})
				.post("/:roomId/join", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { roomId } = roomIdParamsSchema.parse(params);
					const result = await roomService.joinRoom(auth.userId, roomId);

					await broadcastChangedRooms(hub, roomService, result.previousRoomId, result.roomState.roomId);

					return result.roomState;
				})
				.post("/leave", async ({ headers, jwt }) => {
					const auth = await requireAuth(headers, jwt);
					const result = await roomService.leaveCurrentRoom(auth.userId);

					if (result.previousRoomId) {
						await broadcastRoomIfExistsAndCleanup(hub, roomService, result.previousRoomId);
					}

					return { ok: true };
				})
				.get("/:roomId", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { roomId } = roomIdParamsSchema.parse(params);
					return roomService.getAccessibleRoomState(auth.userId, roomId);
				}),
		);
}

async function broadcastChangedRooms(hub: RoomWebSocketHub, roomService: RoomService, previousRoomId: string | null, currentRoomId: string) {
	if (previousRoomId && previousRoomId !== currentRoomId) {
		await broadcastRoomIfExistsAndCleanup(hub, roomService, previousRoomId);
	}

	await broadcastRoomStateAndCleanup(hub, roomService, await roomService.getRoomState(currentRoomId));
}
