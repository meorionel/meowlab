import { db } from "../../db/client";
import type { Cat, Room, User } from "../../db/schema";
import { notFound, roomFull } from "../../shared/errors";
import { UserRepository } from "../users/user.repository";
import { RoomRepository } from "./room.repository";
import type { JoinRoomResult, RoomState } from "./room.types";

const MAX_ROOM_MEMBERS = 20;

export type MeResult = {
	user: Pick<User, "id" | "username">;
	cat: Cat;
	room: Pick<Room, "id" | "ownerUserId">;
};

export class RoomService {
	private readonly rooms = new RoomRepository(db);
	private readonly users = new UserRepository(db);

	async getMe(userId: string): Promise<MeResult> {
		const user = await this.users.findById(userId);

		if (!user) {
			throw notFound("User not found");
		}

		const cat = await this.users.createCatIfMissing(user);
		const ownedRoom = await this.users.createOwnedRoomIfMissing(user.id);
		const membership = await this.rooms.findMembershipByUserId(user.id);

		if (!membership) {
			await this.joinRoom(user.id, ownedRoom.id);
			return {
				user: { id: user.id, username: user.username },
				cat,
				room: { id: ownedRoom.id, ownerUserId: ownedRoom.ownerUserId },
			};
		}

		const currentRoom = await this.rooms.findRoomById(membership.roomId);

		if (!currentRoom) {
			throw notFound("Current room not found");
		}

		return {
			user: { id: user.id, username: user.username },
			cat,
			room: { id: currentRoom.id, ownerUserId: currentRoom.ownerUserId },
		};
	}

	async joinRoom(userId: string, roomId: string): Promise<JoinRoomResult> {
		const previousRoomId = await db.transaction(async (tx) => {
			const txRooms = this.rooms.withClient(tx);
			const room = await txRooms.lockRoomById(roomId);

			if (!room) {
				throw notFound("Room not found");
			}

			const existingMembership = await txRooms.findMembershipByUserId(userId);

			if (existingMembership?.roomId === roomId) {
				return null;
			}

			const memberCount = await txRooms.countMembers(roomId);

			if (memberCount >= MAX_ROOM_MEMBERS) {
				throw roomFull(`Room can contain at most ${MAX_ROOM_MEMBERS} members`);
			}

			const previous = await txRooms.deleteMembershipByUserId(userId);
			const position = createJoinPosition();

			await txRooms.createMembership({
				userId,
				roomId,
				x: position.x,
				y: position.y,
			});

			return previous?.roomId ?? null;
		});

		const roomState = await this.getRoomState(roomId);

		return {
			previousRoomId,
			roomState,
		};
	}

	async leaveCurrentRoom(userId: string) {
		const deleted = await this.rooms.deleteMembershipByUserId(userId);
		return {
			previousRoomId: deleted?.roomId ?? null,
		};
	}

	async leaveRoom(userId: string, roomId: string) {
		const deleted = await this.rooms.deleteMembership({ userId, roomId });
		return {
			previousRoomId: deleted?.roomId ?? null,
		};
	}

	async listRooms(userId: string) {
		return this.rooms.listRooms(userId);
	}

	async getRoomState(roomId: string): Promise<RoomState> {
		const roomState = await this.rooms.getRoomState(roomId);

		if (!roomState) {
			throw notFound("Room not found");
		}

		return roomState;
	}

	async moveCat(input: { userId: string; roomId: string; x: number; y: number }): Promise<RoomState> {
		const updated = await this.rooms.updateMemberPosition(input);

		if (!updated) {
			throw notFound("User is not in this room");
		}

		return this.getRoomState(input.roomId);
	}
}

function createJoinPosition() {
	return {
		x: Math.floor(80 + Math.random() * 640),
		y: Math.floor(80 + Math.random() * 360),
	};
}
