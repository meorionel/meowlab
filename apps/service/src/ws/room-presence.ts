import { RoomService } from "../modules/rooms/room.service";
import type { RoomState } from "../modules/rooms/room.types";
import { type ConnectionMeta, RoomWebSocketHub } from "./room-ws-hub";

export async function broadcastRoomStateAndCleanup(hub: RoomWebSocketHub, roomService: RoomService, roomState: RoomState) {
	const removedConnections = await hub.broadcastRoomState(roomState);
	await cleanupRemovedConnections(hub, roomService, removedConnections);
}

export async function broadcastRoomIfExistsAndCleanup(hub: RoomWebSocketHub, roomService: RoomService, roomId: string) {
	const roomState = await roomService.getRoomStateIfExists(roomId);

	if (!roomState) {
		return;
	}

	await broadcastRoomStateAndCleanup(hub, roomService, roomState);
}

export async function leaveRoomAndBroadcast(hub: RoomWebSocketHub, roomService: RoomService, meta: ConnectionMeta) {
	const result = await roomService.leaveRoom(meta.userId, meta.roomId);

	if (result.previousRoomId) {
		await broadcastRoomIfExistsAndCleanup(hub, roomService, result.previousRoomId);
	}
}

export async function cleanupRemovedConnections(hub: RoomWebSocketHub, roomService: RoomService, removedConnections: ConnectionMeta[]) {
	const changedRoomIds = new Set<string>();

	for (const meta of removedConnections) {
		if (hub.hasUserRoomConnection(meta.userId, meta.roomId)) {
			continue;
		}

		const result = await roomService.leaveRoom(meta.userId, meta.roomId);
		if (result.previousRoomId) {
			changedRoomIds.add(result.previousRoomId);
		}
	}

	for (const roomId of changedRoomIds) {
		await broadcastRoomIfExistsAndCleanup(hub, roomService, roomId);
	}
}
