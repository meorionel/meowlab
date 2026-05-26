import type { RoomState } from "../modules/rooms/room.types";

export type RoomSocket = {
	send(data: string): unknown;
	close(code?: number, reason?: string): void;
};

export const SESSION_REPLACED_CLOSE_CODE = 4001;
export const SESSION_REPLACED_CLOSE_REASON = "SESSION_REPLACED";
export const SESSION_REPLACED_MESSAGE = "该账号已在其他浏览器登录，本页面将退出。";

export type ConnectionMeta = {
	userId: string;
	roomId: string;
};

type ConnectionRecord = {
	socket: RoomSocket;
	meta: ConnectionMeta;
	lastSeenAt: number;
};

export type PomodoroTimerInstanceState = {
	userId: string;
	roomId: string;
	endTime: number;
	durationMinutes: number;
	startedAt: number;
	syncInterval: ReturnType<typeof setInterval>;
	completionTimeout: ReturnType<typeof setTimeout>;
};

export class RoomWebSocketHub {
	private readonly rooms = new Map<string, Set<string>>();
	private readonly connections = new Map<string, ConnectionRecord>();
	private readonly pomodoroTimers = new Map<string, PomodoroTimerInstanceState>();

	add(connectionId: string, socket: RoomSocket, meta: ConnectionMeta) {
		const removedConnections = this.closeOtherUserSockets(meta.userId);

		const roomConnections = this.rooms.get(meta.roomId) ?? new Set<string>();
		roomConnections.add(connectionId);
		this.rooms.set(meta.roomId, roomConnections);
		this.connections.set(connectionId, { socket, meta, lastSeenAt: Date.now() });

		return removedConnections;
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

	setPomodoroTimer(instance: PomodoroTimerInstanceState) {
		this.clearPomodoroTimer(instance.userId);
		this.pomodoroTimers.set(instance.userId, instance);
	}

	getPomodoroTimer(userId: string) {
		return this.pomodoroTimers.get(userId);
	}

	clearPomodoroTimer(userId: string) {
		const timer = this.pomodoroTimers.get(userId);
		if (!timer) {
			return false;
		}

		clearInterval(timer.syncInterval);
		clearTimeout(timer.completionTimeout);
		this.pomodoroTimers.delete(userId);
		return true;
	}

	async broadcastPomodoroTimer(userId: string, roomId: string, remainingSeconds: number, totalSeconds: number) {
		return this.broadcast(roomId, {
			type: "pomodoro_timer",
			payload: { userId, remainingSeconds, totalSeconds },
		});
	}

	async broadcastPomodoroComplete(roomId: string, userId: string) {
		return this.broadcast(roomId, {
			type: "pomodoro_complete",
			payload: { userId },
		});
	}

	async broadcastPomodoroStop(roomId: string, userId: string) {
		return this.broadcast(roomId, {
			type: "pomodoro_stop",
			payload: { userId },
		});
	}

	replaceUserSession(userId: string, excludeConnectionId?: string) {
		return this.closeUserSockets(userId, {
			excludeConnectionId,
			message: {
				type: "session_replaced",
				payload: {
					message: SESSION_REPLACED_MESSAGE,
				},
			},
			closeCode: SESSION_REPLACED_CLOSE_CODE,
			closeReason: SESSION_REPLACED_CLOSE_REASON,
		});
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
		return this.closeUserSockets(userId);
	}

	private closeUserSockets(
		userId: string,
		options: {
			excludeConnectionId?: string;
			message?: unknown;
			closeCode?: number;
			closeReason?: string;
		} = {},
	) {
		const removed: ConnectionMeta[] = [];
		const encodedMessage = options.message ? JSON.stringify(options.message) : null;

		for (const [connectionId, { socket, meta }] of this.connections.entries()) {
			if (connectionId === options.excludeConnectionId) {
				continue;
			}

			if (meta.userId === userId) {
				const removedMeta = this.remove(connectionId);
				if (removedMeta) {
					removed.push(removedMeta);
				}

				if (encodedMessage) {
					try {
						socket.send(encodedMessage);
					} catch {
						// The socket is already unavailable; closing below is still enough to stop it.
					}
				}

				socket.close(options.closeCode ?? 1000, options.closeReason ?? "Joined from another connection");
			}
		}

		return removed;
	}
}
