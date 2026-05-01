import { and, desc, eq, inArray, or } from "drizzle-orm";
import type { DbClient } from "../../db/client";
import { cats, friendRequests, friendships, users, type FriendRequest, type Friendship, type User } from "../../db/schema";

export type FriendUserRow = Pick<User, "id" | "uid"> & {
	catId: string;
	catName: string;
};

export type FriendRow = FriendUserRow & {
	createdAt: Date;
};

export type FriendRequestRow = {
	id: string;
	status: string;
	createdAt: Date;
	updatedAt: Date;
	userId: string;
	uid: string;
	catId: string;
	catName: string;
};

export class FriendRepository {
	constructor(private readonly db: DbClient) {}

	withClient(db: DbClient) {
		return new FriendRepository(db);
	}

	async findUserByUid(uid: string): Promise<User | null> {
		const [user] = await this.db.select().from(users).where(eq(users.uid, uid)).limit(1);

		return user ?? null;
	}

	async lockUsersById(userIds: string[]): Promise<void> {
		const uniqueUserIds = [...new Set(userIds)].sort();

		if (uniqueUserIds.length === 0) {
			return;
		}

		await this.db.select({ id: users.id }).from(users).where(inArray(users.id, uniqueUserIds)).for("update");
	}

	async findFriendship(userId: string, friendUserId: string): Promise<Friendship | null> {
		const [leftUserId, rightUserId] = normalizeFriendPair(userId, friendUserId);
		const [friendship] = await this.db
			.select()
			.from(friendships)
			.where(and(eq(friendships.userId, leftUserId), eq(friendships.friendUserId, rightUserId)))
			.limit(1);

		return friendship ?? null;
	}

	async findPendingRequestBetween(userId: string, friendUserId: string): Promise<FriendRequest | null> {
		const [request] = await this.db
			.select()
			.from(friendRequests)
			.where(
				and(
					eq(friendRequests.status, "pending"),
					or(
						and(eq(friendRequests.requesterUserId, userId), eq(friendRequests.receiverUserId, friendUserId)),
						and(eq(friendRequests.requesterUserId, friendUserId), eq(friendRequests.receiverUserId, userId)),
					),
				),
			)
			.limit(1);

		return request ?? null;
	}

	async createRequest(input: { requesterUserId: string; receiverUserId: string }): Promise<FriendRequest> {
		const [request] = await this.db
			.insert(friendRequests)
			.values({
				requesterUserId: input.requesterUserId,
				receiverUserId: input.receiverUserId,
				status: "pending",
			})
			.returning();

		return request!;
	}

	async lockRequestById(requestId: string): Promise<FriendRequest | null> {
		const [request] = await this.db.select().from(friendRequests).where(eq(friendRequests.id, requestId)).for("update").limit(1);

		return request ?? null;
	}

	async updateRequestStatus(requestId: string, status: "accepted" | "declined" | "canceled"): Promise<FriendRequest | null> {
		const now = new Date();
		const [request] = await this.db
			.update(friendRequests)
			.set({
				status,
				updatedAt: now,
				respondedAt: now,
			})
			.where(eq(friendRequests.id, requestId))
			.returning();

		return request ?? null;
	}

	async createFriendship(userId: string, friendUserId: string): Promise<Friendship> {
		const [leftUserId, rightUserId] = normalizeFriendPair(userId, friendUserId);
		const [created] = await this.db
			.insert(friendships)
			.values({
				userId: leftUserId,
				friendUserId: rightUserId,
			})
			.onConflictDoNothing({ target: [friendships.userId, friendships.friendUserId] })
			.returning();

		return created ?? (await this.findFriendship(userId, friendUserId))!;
	}

	async deleteFriendship(userId: string, friendUserId: string): Promise<Friendship | null> {
		const [leftUserId, rightUserId] = normalizeFriendPair(userId, friendUserId);
		const [deleted] = await this.db
			.delete(friendships)
			.where(and(eq(friendships.userId, leftUserId), eq(friendships.friendUserId, rightUserId)))
			.returning();

		return deleted ?? null;
	}

	async listFriends(viewerUserId: string): Promise<FriendRow[]> {
		const leftRows = await this.db
			.select({
				id: users.id,
				uid: users.uid,
				catId: cats.id,
				catName: cats.name,
				createdAt: friendships.createdAt,
			})
			.from(friendships)
			.innerJoin(users, eq(friendships.friendUserId, users.id))
			.innerJoin(cats, eq(cats.userId, users.id))
			.where(eq(friendships.userId, viewerUserId));

		const rightRows = await this.db
			.select({
				id: users.id,
				uid: users.uid,
				catId: cats.id,
				catName: cats.name,
				createdAt: friendships.createdAt,
			})
			.from(friendships)
			.innerJoin(users, eq(friendships.userId, users.id))
			.innerJoin(cats, eq(cats.userId, users.id))
			.where(eq(friendships.friendUserId, viewerUserId));

		return [...leftRows, ...rightRows].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
	}

	async listIncomingRequests(viewerUserId: string): Promise<FriendRequestRow[]> {
		return this.db
			.select({
				id: friendRequests.id,
				status: friendRequests.status,
				createdAt: friendRequests.createdAt,
				updatedAt: friendRequests.updatedAt,
				userId: users.id,
				uid: users.uid,
				catId: cats.id,
				catName: cats.name,
			})
			.from(friendRequests)
			.innerJoin(users, eq(friendRequests.requesterUserId, users.id))
			.innerJoin(cats, eq(cats.userId, users.id))
			.where(and(eq(friendRequests.receiverUserId, viewerUserId), eq(friendRequests.status, "pending")))
			.orderBy(desc(friendRequests.createdAt));
	}

	async listOutgoingRequests(viewerUserId: string): Promise<FriendRequestRow[]> {
		return this.db
			.select({
				id: friendRequests.id,
				status: friendRequests.status,
				createdAt: friendRequests.createdAt,
				updatedAt: friendRequests.updatedAt,
				userId: users.id,
				uid: users.uid,
				catId: cats.id,
				catName: cats.name,
			})
			.from(friendRequests)
			.innerJoin(users, eq(friendRequests.receiverUserId, users.id))
			.innerJoin(cats, eq(cats.userId, users.id))
			.where(and(eq(friendRequests.requesterUserId, viewerUserId), eq(friendRequests.status, "pending")))
			.orderBy(desc(friendRequests.createdAt));
	}
}

export function normalizeFriendPair(userId: string, friendUserId: string): [string, string] {
	return userId < friendUserId ? [userId, friendUserId] : [friendUserId, userId];
}
