import { relations, sql } from "drizzle-orm";
import { index, integer, pgSequence, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const usersUidSeq = pgSequence("users_uid_seq");

export const users = pgTable(
	"users",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		email: varchar("email", { length: 254 }).notNull(),
		uid: varchar("uid", { length: 9 })
			.notNull()
			.default(sql`lpad(nextval('users_uid_seq')::text, 9, '0')`),
		passwordHash: varchar("password_hash", { length: 255 }).notNull(),
		sessionVersion: integer("session_version").notNull().default(0),
		emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [uniqueIndex("users_email_unique").on(table.email), uniqueIndex("users_uid_unique").on(table.uid)],
);

export const cats = pgTable(
	"cats",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		name: varchar("name", { length: 64 }).notNull(),
		mood: varchar("mood", { length: 32 }).notNull().default("calm"),
		affection: integer("affection").notNull().default(0),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [uniqueIndex("cats_user_id_unique").on(table.userId)],
);

export const rooms = pgTable(
	"rooms",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		ownerUserId: uuid("owner_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [uniqueIndex("rooms_owner_user_id_unique").on(table.ownerUserId)],
);

export const roomMembers = pgTable(
	"room_members",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		roomId: uuid("room_id")
			.notNull()
			.references(() => rooms.id, { onDelete: "cascade" }),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		x: integer("x").notNull().default(0),
		y: integer("y").notNull().default(0),
		joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [uniqueIndex("room_members_room_user_unique").on(table.roomId, table.userId), uniqueIndex("room_members_user_id_unique").on(table.userId)],
);

export const emailVerifications = pgTable(
	"email_verifications",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		purpose: varchar("purpose", { length: 64 }).notNull(),
		email: varchar("email", { length: 254 }).notNull(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		tokenHash: varchar("token_hash", { length: 64 }).notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		consumedAt: timestamp("consumed_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("email_verifications_token_hash_unique").on(table.tokenHash),
		index("email_verifications_user_purpose_idx").on(table.userId, table.purpose),
	],
);

export const friendRequests = pgTable(
	"friend_requests",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		requesterUserId: uuid("requester_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		receiverUserId: uuid("receiver_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		status: varchar("status", { length: 16 }).notNull().default("pending"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
		respondedAt: timestamp("responded_at", { withTimezone: true }),
	},
	(table) => [
		index("friend_requests_requester_status_idx").on(table.requesterUserId, table.status),
		index("friend_requests_receiver_status_idx").on(table.receiverUserId, table.status),
		index("friend_requests_pair_status_idx").on(table.requesterUserId, table.receiverUserId, table.status),
	],
);

export const friendships = pgTable(
	"friendships",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		friendUserId: uuid("friend_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("friendships_pair_unique").on(table.userId, table.friendUserId),
		index("friendships_user_id_idx").on(table.userId),
		index("friendships_friend_user_id_idx").on(table.friendUserId),
	],
);

export const usersRelations = relations(users, ({ one, many }) => ({
	cat: one(cats),
	ownedRoom: one(rooms),
	memberships: many(roomMembers),
	sentFriendRequests: many(friendRequests, { relationName: "sentFriendRequests" }),
	receivedFriendRequests: many(friendRequests, { relationName: "receivedFriendRequests" }),
	friendships: many(friendships, { relationName: "userFriendships" }),
	friendOf: many(friendships, { relationName: "friendUserFriendships" }),
}));

export const catsRelations = relations(cats, ({ one }) => ({
	user: one(users, {
		fields: [cats.userId],
		references: [users.id],
	}),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
	owner: one(users, {
		fields: [rooms.ownerUserId],
		references: [users.id],
	}),
	members: many(roomMembers),
}));

export const roomMembersRelations = relations(roomMembers, ({ one }) => ({
	room: one(rooms, {
		fields: [roomMembers.roomId],
		references: [rooms.id],
	}),
	user: one(users, {
		fields: [roomMembers.userId],
		references: [users.id],
	}),
}));

export const emailVerificationsRelations = relations(emailVerifications, ({ one }) => ({
	user: one(users, {
		fields: [emailVerifications.userId],
		references: [users.id],
	}),
}));

export const friendRequestsRelations = relations(friendRequests, ({ one }) => ({
	requester: one(users, {
		fields: [friendRequests.requesterUserId],
		references: [users.id],
		relationName: "sentFriendRequests",
	}),
	receiver: one(users, {
		fields: [friendRequests.receiverUserId],
		references: [users.id],
		relationName: "receivedFriendRequests",
	}),
}));

export const friendshipsRelations = relations(friendships, ({ one }) => ({
	user: one(users, {
		fields: [friendships.userId],
		references: [users.id],
		relationName: "userFriendships",
	}),
	friend: one(users, {
		fields: [friendships.friendUserId],
		references: [users.id],
		relationName: "friendUserFriendships",
	}),
}));

export type User = typeof users.$inferSelect;
export type Cat = typeof cats.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type RoomMember = typeof roomMembers.$inferSelect;
export type EmailVerification = typeof emailVerifications.$inferSelect;
export type FriendRequest = typeof friendRequests.$inferSelect;
export type Friendship = typeof friendships.$inferSelect;
