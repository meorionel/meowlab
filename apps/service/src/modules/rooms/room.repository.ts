import { and, count, desc, eq } from "drizzle-orm";
import type { DbClient } from "../../db/client";
import { cats, roomMembers, rooms, users, type Room, type RoomMember } from "../../db/schema";
import { getRoomMap } from "./room-map";
import type { RoomListItem, RoomState } from "./room.types";

export class RoomRepository {
	constructor(private readonly db: DbClient) {}

	withClient(db: DbClient) {
		return new RoomRepository(db);
	}

	async findRoomById(roomId: string): Promise<Room | null> {
		const [room] = await this.db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);

		return room ?? null;
	}

	async lockRoomById(roomId: string): Promise<Room | null> {
		const [room] = await this.db.select().from(rooms).where(eq(rooms.id, roomId)).for("update").limit(1);

		return room ?? null;
	}

	async findMembershipByUserId(userId: string): Promise<RoomMember | null> {
		const [member] = await this.db.select().from(roomMembers).where(eq(roomMembers.userId, userId)).limit(1);

		return member ?? null;
	}

	async findMembership(userId: string, roomId: string): Promise<RoomMember | null> {
		const [member] = await this.db
			.select()
			.from(roomMembers)
			.where(and(eq(roomMembers.userId, userId), eq(roomMembers.roomId, roomId)))
			.limit(1);

		return member ?? null;
	}

	async countMembers(roomId: string): Promise<number> {
		const [result] = await this.db.select({ value: count() }).from(roomMembers).where(eq(roomMembers.roomId, roomId));

		return result?.value ?? 0;
	}

	async deleteMembershipByUserId(userId: string): Promise<RoomMember | null> {
		const [deleted] = await this.db.delete(roomMembers).where(eq(roomMembers.userId, userId)).returning();

		return deleted ?? null;
	}

	async deleteMembership(input: { userId: string; roomId: string }): Promise<RoomMember | null> {
		const [deleted] = await this.db
			.delete(roomMembers)
			.where(and(eq(roomMembers.userId, input.userId), eq(roomMembers.roomId, input.roomId)))
			.returning();

		return deleted ?? null;
	}

	async deleteRoomById(roomId: string): Promise<Room | null> {
		const [deleted] = await this.db.delete(rooms).where(eq(rooms.id, roomId)).returning();

		return deleted ?? null;
	}

	async createMembership(input: { userId: string; roomId: string; x: number; y: number }): Promise<RoomMember> {
		const [created] = await this.db.insert(roomMembers).values(input).returning();

		return created!;
	}

	async updateMemberPosition(input: { userId: string; roomId: string; x: number; y: number }): Promise<RoomMember | null> {
		const [updated] = await this.db
			.update(roomMembers)
			.set({ x: input.x, y: input.y })
			.where(and(eq(roomMembers.userId, input.userId), eq(roomMembers.roomId, input.roomId)))
			.returning();

		return updated ?? null;
	}

	async listRooms(viewerUserId: string): Promise<RoomListItem[]> {
		const rows = await this.db
			.select({
				id: rooms.id,
				ownerUserId: rooms.ownerUserId,
				ownerUsername: users.username,
				memberCount: count(roomMembers.id),
			})
			.from(rooms)
			.innerJoin(users, eq(rooms.ownerUserId, users.id))
			.innerJoin(roomMembers, eq(roomMembers.roomId, rooms.id))
			.groupBy(rooms.id, rooms.ownerUserId, rooms.createdAt, users.username)
			.orderBy(desc(rooms.createdAt));

		return rows.map((row) => ({
			...row,
			isOwner: row.ownerUserId === viewerUserId,
		}));
	}

	async getRoomState(roomId: string): Promise<RoomState | null> {
		const room = await this.findRoomById(roomId);

		if (!room) {
			return null;
		}

		const rows = await this.db
			.select({
				userId: users.id,
				username: users.username,
				catId: cats.id,
				catName: cats.name,
				catMood: cats.mood,
				catAffection: cats.affection,
				x: roomMembers.x,
				y: roomMembers.y,
			})
			.from(roomMembers)
			.innerJoin(users, eq(roomMembers.userId, users.id))
			.innerJoin(cats, eq(cats.userId, users.id))
			.where(eq(roomMembers.roomId, roomId))
			.orderBy(roomMembers.joinedAt);

		return {
			roomId: room.id,
			ownerUserId: room.ownerUserId,
			map: getRoomMap(),
			members: rows.map((row) => ({
				userId: row.userId,
				username: row.username,
				cat: {
					id: row.catId,
					name: row.catName,
					mood: row.catMood,
					affection: row.catAffection,
				},
				position: {
					x: row.x,
					y: row.y,
				},
			})),
		};
	}
}
