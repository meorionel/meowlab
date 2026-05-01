import { db } from "../../db/client";
import type { Cat, Room, User } from "../../db/schema";
import { badRequest, forbidden, notFound, roomFull } from "../../shared/errors";
import { UserRepository } from "../users/user.repository";
import type { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { clampToWalkableRoomPosition, createJoinPosition, isWalkableRoomPosition } from "./room-map";
import { RoomRepository } from "./room.repository";
import type { JoinRoomResult, LeaveRoomResult, RoomState } from "./room.types";

const MAX_ROOM_MEMBERS = 20;

export type MeResult = {
	user: Pick<User, "id" | "email" | "uid">;
	cat: Cat;
	room: Pick<Room, "id" | "ownerUserId">;
};

export class RoomService {
	private readonly rooms = new RoomRepository(db);
	private readonly users = new UserRepository(db);

	constructor(private readonly hub?: RoomWebSocketHub) {}

	async getMe(userId: string): Promise<MeResult> {
		const user = await this.users.findById(userId);

		if (!user) {
			throw notFound("User not found");
		}

		const cat = await this.users.createCatIfMissing(user);
		const membership = await this.rooms.findMembershipByUserId(user.id);

		if (!membership) {
			const ownedRoom = await this.users.createOwnedRoomIfMissing(user.id);
			await this.joinRoom(user.id, ownedRoom.id);
			return {
				user: { id: user.id, email: user.email, uid: user.uid },
				cat,
				room: { id: ownedRoom.id, ownerUserId: ownedRoom.ownerUserId },
			};
		}

		const currentRoom = await this.rooms.findRoomById(membership.roomId);

		if (!currentRoom) {
			throw notFound("Current room not found");
		}

		return {
			user: { id: user.id, email: user.email, uid: user.uid },
			cat,
			room: { id: currentRoom.id, ownerUserId: currentRoom.ownerUserId },
		};
	}

	async joinRoom(userId: string, roomId: string): Promise<JoinRoomResult> {
		const previousRoom = await db.transaction(async (tx) => {
			const txRooms = this.rooms.withClient(tx);
			const existingMembership = await txRooms.findMembershipByUserId(userId);
			const lockedRooms = await lockRoomsById(txRooms, [roomId, existingMembership?.roomId]);
			const room = lockedRooms.get(roomId);

			if (!room) {
				throw notFound("Room not found");
			}

			if (existingMembership?.roomId === roomId) {
				return {
					roomId: null,
					deleted: false,
				};
			}

			if (room.ownerUserId !== userId && !(await this.hasOnlineFriendInRoom(txRooms, userId, roomId))) {
				throw forbidden("You can only join your own room or a friend's room");
			}

			const memberCount = await txRooms.countMembers(roomId);

			if (memberCount >= MAX_ROOM_MEMBERS) {
				throw roomFull(`Room can contain at most ${MAX_ROOM_MEMBERS} members`);
			}

			const previousRoomId = existingMembership?.roomId ?? null;
			const previous = previousRoomId ? await txRooms.deleteMembership({ userId, roomId: previousRoomId }) : null;
			const position = createJoinPosition();

			await txRooms.createMembership({
				userId,
				roomId,
				x: position.x,
				y: position.y,
			});

			return previous ? await cleanupEmptyRoom(txRooms, previous.roomId) : { roomId: null, deleted: false };
		});

		const roomState = await this.getRoomState(roomId);

		return {
			previousRoomId: previousRoom.roomId,
			previousRoomDeleted: previousRoom.deleted,
			roomState,
		};
	}

	async leaveCurrentRoom(userId: string): Promise<LeaveRoomResult> {
		return db.transaction(async (tx) => {
			const txRooms = this.rooms.withClient(tx);
			const membership = await txRooms.findMembershipByUserId(userId);

			if (!membership) {
				return {
					previousRoomId: null,
					previousRoomDeleted: false,
				};
			}

			await txRooms.lockRoomById(membership.roomId);
			const deleted = await txRooms.deleteMembership({ userId, roomId: membership.roomId });

			if (!deleted) {
				return {
					previousRoomId: null,
					previousRoomDeleted: false,
				};
			}

			const previousRoom = await cleanupEmptyRoom(txRooms, deleted.roomId);

			return {
				previousRoomId: previousRoom.roomId,
				previousRoomDeleted: previousRoom.deleted,
			};
		});
	}

	async leaveRoom(userId: string, roomId: string): Promise<LeaveRoomResult> {
		return db.transaction(async (tx) => {
			const txRooms = this.rooms.withClient(tx);
			await txRooms.lockRoomById(roomId);
			const deleted = await txRooms.deleteMembership({ userId, roomId });

			if (!deleted) {
				return {
					previousRoomId: null,
					previousRoomDeleted: false,
				};
			}

			const previousRoom = await cleanupEmptyRoom(txRooms, deleted.roomId);

			return {
				previousRoomId: previousRoom.roomId,
				previousRoomDeleted: previousRoom.deleted,
			};
		});
	}

	async listRooms(userId: string) {
		return this.rooms.listRooms(userId);
	}

	async getRoomStateIfExists(roomId: string): Promise<RoomState | null> {
		const roomState = await this.rooms.getRoomState(roomId);
		return roomState ? normalizeRoomStatePositions(roomState) : null;
	}

	async getRoomState(roomId: string): Promise<RoomState> {
		const roomState = await this.getRoomStateIfExists(roomId);

		if (!roomState) {
			throw notFound("Room not found");
		}

		return roomState;
	}

	async getAccessibleRoomState(userId: string, roomId: string): Promise<RoomState> {
		await this.assertCanAccessRoom(userId, roomId);
		return this.getRoomState(roomId);
	}

	async moveCat(input: { userId: string; roomId: string; x: number; y: number }): Promise<RoomState> {
		if (!isWalkableRoomPosition(input)) {
			throw badRequest("Cat can only move on land");
		}

		const updated = await this.rooms.updateMemberPosition(input);

		if (!updated) {
			throw notFound("User is not in this room");
		}

		return this.getRoomState(input.roomId);
	}

	private async assertCanAccessRoom(userId: string, roomId: string) {
		const room = await this.rooms.findRoomById(roomId);

		if (!room) {
			throw notFound("Room not found");
		}

		const membership = await this.rooms.findMembership(userId, roomId);

		if (membership || room.ownerUserId === userId || (await this.hasOnlineFriendInRoom(this.rooms, userId, roomId))) {
			return;
		}

		throw forbidden("You can only view your own room or a friend's room");
	}

	private async hasOnlineFriendInRoom(rooms: RoomRepository, userId: string, roomId: string) {
		const onlineRoomUserIds = this.hub?.getRoomUserIds(roomId) ?? [];
		return rooms.hasFriendAmongUsers(userId, onlineRoomUserIds);
	}
}

function normalizeRoomStatePositions(roomState: RoomState): RoomState {
	return {
		...roomState,
		members: roomState.members.map((member) => ({
			...member,
			position: isWalkableRoomPosition(member.position) ? member.position : clampToWalkableRoomPosition(member.position),
		})),
	};
}

async function cleanupEmptyRoom(rooms: RoomRepository, roomId: string) {
	const memberCount = await rooms.countMembers(roomId);

	if (memberCount > 0) {
		return {
			roomId,
			deleted: false,
		};
	}

	await rooms.deleteRoomById(roomId);

	return {
		roomId,
		deleted: true,
	};
}

async function lockRoomsById(rooms: RoomRepository, roomIds: Array<string | null | undefined>) {
	const lockedRooms = new Map<string, Room>();
	const uniqueRoomIds = [...new Set(roomIds.filter((roomId): roomId is string => Boolean(roomId)))].sort();

	for (const roomId of uniqueRoomIds) {
		const room = await rooms.lockRoomById(roomId);
		if (room) {
			lockedRooms.set(roomId, room);
		}
	}

	return lockedRooms;
}
