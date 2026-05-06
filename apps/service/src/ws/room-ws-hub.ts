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
	lastSeenAt: number;
};

export class RoomWebSocketHub {
	private readonly rooms = new Map<string, Set<string>>();
	private readonly connections = new Map<string, ConnectionRecord>();

	add(connectionId: string, socket: RoomSocket, meta: ConnectionMeta) {
		this.closeOtherUserSockets(meta.userId);

		const roomConnections = this.rooms.get(meta.roomId) ?? new Set<string>();
		roomConnections.add(connectionId);
		this.rooms.set(meta.roomId, roomConnections);
		this.connections.set(connectionId, { socket, meta, lastSeenAt: Date.now() });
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

	touch(connectionId: string) {
		const connection = this.connections.get(connectionId);

		if (!connection) {
			return false;
		}

		connection.lastSeenAt = Date.now();
		return true;
	}

	sweepStaleConnections(staleBefore: number) {
		const removed: ConnectionMeta[] = [];

		for (const [connectionId, connection] of this.connections.entries()) {
			if (connection.lastSeenAt >= staleBefore) {
				continue;
			}

			const meta = this.remove(connectionId);
			if (meta) {
				removed.push(meta);
			}

			connection.socket.close(1000, "Presence heartbeat timed out");
		}

		return removed;
	}

	hasUserRoomConnection(userId: string, roomId: string) {
		for (const { meta } of this.connections.values()) {
			if (meta.userId === userId && meta.roomId === roomId) {
				return true;
			}
		}

		return false;
	}

	getUserRoomId(userId: string) {
		for (const { meta } of this.connections.values()) {
			if (meta.userId === userId) {
				return meta.roomId;
			}
		}

		return null;
	}

	getRoomUserIds(roomId: string) {
		const userIds = new Set<string>();

		for (const { meta } of this.connections.values()) {
			if (meta.roomId === roomId) {
				userIds.add(meta.userId);
			}
		}

		return [...userIds];
	}

	countRoomUsers(roomId: string) {
		return this.getRoomUserIds(roomId).length;
	}

	async broadcastRoomState(roomState: RoomState) {
		return this.broadcast(roomState.roomId, {
			type: "room_state",
			payload: roomState,
		});
	}

	async broadcastCatJump(roomId: string, userId: string, excludeConnectionId?: string) {
		return this.broadcast(
			roomId,
			{
				type: "cat_jump",
				payload: {
					userId,
				},
			},
			{ excludeConnectionId },
		);
	}

	private broadcast(roomId: string, message: unknown, options?: { excludeConnectionId?: string }) {
		const encoded = JSON.stringify(message);
		const roomConnections = this.rooms.get(roomId);
		const removed: ConnectionMeta[] = [];

		if (!roomConnections) {
			return removed;
		}

		for (const connectionId of roomConnections) {
			if (connectionId === options?.excludeConnectionId) {
				continue;
			}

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

	private closeOtherUserSockets(userId: string) {
		for (const [connectionId, { socket, meta }] of this.connections.entries()) {
			if (meta.userId === userId) {
				this.remove(connectionId);
				socket.close(1000, "Joined from another connection");
			}
		}
	}
}
