import type { RoomState } from "../modules/rooms/room.types";

export type RoomSocket = {
	send(data: string): unknown;
	close(code?: number, reason?: string): void;
};

type ConnectionMeta = {
	userId: string;
	roomId: string;
};

export class RoomWebSocketHub {
	private readonly rooms = new Map<string, Set<RoomSocket>>();
	private readonly connections = new Map<RoomSocket, ConnectionMeta>();

	add(socket: RoomSocket, meta: ConnectionMeta) {
		this.closeOtherRoomSockets(meta.userId, meta.roomId);

		const roomSockets = this.rooms.get(meta.roomId) ?? new Set<RoomSocket>();
		roomSockets.add(socket);
		this.rooms.set(meta.roomId, roomSockets);
		this.connections.set(socket, meta);
	}

	remove(socket: RoomSocket) {
		const meta = this.connections.get(socket);

		if (!meta) {
			return null;
		}

		this.connections.delete(socket);
		const roomSockets = this.rooms.get(meta.roomId);
		roomSockets?.delete(socket);

		if (roomSockets?.size === 0) {
			this.rooms.delete(meta.roomId);
		}

		return meta;
	}

	async broadcastRoomState(roomState: RoomState) {
		this.broadcast(roomState.roomId, {
			type: "room_state",
			payload: roomState,
		});
	}

	private broadcast(roomId: string, message: unknown) {
		const encoded = JSON.stringify(message);
		const roomSockets = this.rooms.get(roomId);

		if (!roomSockets) {
			return;
		}

		for (const socket of roomSockets) {
			socket.send(encoded);
		}
	}

	private closeOtherRoomSockets(userId: string, roomId: string) {
		for (const [socket, meta] of this.connections.entries()) {
			if (meta.userId === userId && meta.roomId !== roomId) {
				this.remove(socket);
				socket.close(1000, "Joined another room");
			}
		}
	}
}
