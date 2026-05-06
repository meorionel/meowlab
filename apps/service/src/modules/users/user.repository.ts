import { eq, sql } from "drizzle-orm";
import type { DbClient } from "../../db/client";
import { cats, rooms, users, type Cat, type Room, type User } from "../../db/schema";

export type CreateUserWithCatInput = {
	email: string;
	passwordHash: string;
	catName: string;
};

export class UserRepository {
	constructor(private readonly db: DbClient) {}

	withClient(db: DbClient) {
		return new UserRepository(db);
	}

	async findById(userId: string): Promise<User | null> {
		const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);

		return user ?? null;
	}

	async findByEmail(email: string): Promise<User | null> {
		const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);

		return user ?? null;
	}

	async findByUid(uid: string): Promise<User | null> {
		const [user] = await this.db.select().from(users).where(eq(users.uid, uid)).limit(1);

		return user ?? null;
	}

	async updatePasswordHash(userId: string, passwordHash: string): Promise<User | null> {
		const [user] = await this.db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId)).returning();

		return user ?? null;
	}

	async incrementSessionVersion(userId: string): Promise<User | null> {
		const [user] = await this.db
			.update(users)
			.set({ sessionVersion: sql`${users.sessionVersion} + 1`, updatedAt: new Date() })
			.where(eq(users.id, userId))
			.returning();

		return user ?? null;
	}

	async markEmailVerified(userId: string, verifiedAt: Date): Promise<User | null> {
		const [user] = await this.db
			.update(users)
			.set({ emailVerifiedAt: verifiedAt, updatedAt: verifiedAt })
			.where(eq(users.id, userId))
			.returning();

		return user ?? null;
	}

	async createUserWithCat(input: CreateUserWithCatInput): Promise<{ user: User; cat: Cat }> {
		const [user] = await this.db
			.insert(users)
			.values({
				email: input.email,
				passwordHash: input.passwordHash,
			})
			.returning();

		const [cat] = await this.db
			.insert(cats)
			.values({
				userId: user!.id,
				name: input.catName,
				mood: "calm",
				affection: 0,
			})
			.returning();

		return {
			user: user!,
			cat: cat!,
		};
	}

	async findCatByUserId(userId: string): Promise<Cat | null> {
		const [cat] = await this.db.select().from(cats).where(eq(cats.userId, userId)).limit(1);

		return cat ?? null;
	}

	async createCatIfMissing(user: Pick<User, "id" | "uid">): Promise<Cat> {
		const existing = await this.findCatByUserId(user.id);

		if (existing) {
			return existing;
		}

		const [created] = await this.db
			.insert(cats)
			.values({
				userId: user.id,
				name: user.uid,
				mood: "calm",
				affection: 0,
			})
			.onConflictDoNothing({ target: cats.userId })
			.returning();

		return created ?? (await this.findCatByUserId(user.id))!;
	}

	async findOwnedRoom(userId: string): Promise<Room | null> {
		const [room] = await this.db.select().from(rooms).where(eq(rooms.ownerUserId, userId)).limit(1);

		return room ?? null;
	}

	async createOwnedRoomIfMissing(userId: string): Promise<Room> {
		const existing = await this.findOwnedRoom(userId);

		if (existing) {
			return existing;
		}

		const [created] = await this.db.insert(rooms).values({ ownerUserId: userId }).onConflictDoNothing({ target: rooms.ownerUserId }).returning();

		return created ?? (await this.findOwnedRoom(userId))!;
	}
}
