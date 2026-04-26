import type { RoomState } from "../modules/rooms/room.types";

export type RoomSocket = {
	send(data: string): unknown;
	close(code?: number, reason?: string): void;
};

export type ConnectionMeta = {
	userId: string;
	roomId: string;
};

type ConnectionRecord = {
	socket: RoomSocket;
	meta: ConnectionMeta;
};

export class RoomWebSocketHub {
	private readonly rooms = new Map<string, Set<string>>();
	private readonly connections = new Map<string, ConnectionRecord>();

	add(connectionId: string, socket: RoomSocket, meta: ConnectionMeta) {
		this.closeOtherRoomSockets(meta.userId, meta.roomId);

		const roomConnections = this.rooms.get(meta.roomId) ?? new Set<string>();
		roomConnections.add(connectionId);
		this.rooms.set(meta.roomId, roomConnections);
		this.connections.set(connectionId, { socket, meta });
	}

	remove(connectionId: string) {
		const connection = this.connections.get(connectionId);

		if (!connection) {
			return null;
		}

		this.connections.delete(connectionId);
		const roomConnections = this.rooms.get(connection.meta.roomId);
		roomConnections?.delete(connectionId);

		if (roomConnections?.size === 0) {
			this.rooms.delete(connection.meta.roomId);
		}

		return connection.meta;
	}

	hasUserRoomConnection(userId: string, roomId: string) {
		for (const { meta } of this.connections.values()) {
			if (meta.userId === userId && meta.roomId === roomId) {
				return true;
			}
		}

		return false;
	}

	async broadcastRoomState(roomState: RoomState) {
		return this.broadcast(roomState.roomId, {
			type: "room_state",
			payload: roomState,
		});
	}

	private broadcast(roomId: string, message: unknown) {
		const encoded = JSON.stringify(message);
		const roomConnections = this.rooms.get(roomId);
		const removed: ConnectionMeta[] = [];

		if (!roomConnections) {
			return removed;
		}

		for (const connectionId of roomConnections) {
			const connection = this.connections.get(connectionId);
			if (!connection) {
				roomConnections.delete(connectionId);
				continue;
			}

			try {
				connection.socket.send(encoded);
			} catch {
				const meta = this.remove(connectionId);
				if (meta) {
					removed.push(meta);
				}
			}
		}

		return removed;
	}

	private closeOtherRoomSockets(userId: string, roomId: string) {
		for (const [connectionId, { socket, meta }] of this.connections.entries()) {
			if (meta.userId === userId && meta.roomId !== roomId) {
				this.remove(connectionId);
				socket.close(1000, "Joined another room");
			}
		}
	}
}
