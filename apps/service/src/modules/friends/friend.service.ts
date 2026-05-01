import { db } from "../../db/client";
import { badRequest, conflict, forbidden, notFound } from "../../shared/errors";
import { RoomRepository } from "../rooms/room.repository";
import type { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { FriendRepository, type FriendRequestRow, type FriendRow } from "./friend.repository";
import type { FriendRequestStatus, FriendsResponse } from "./friend.types";

export class FriendService {
	private readonly friends = new FriendRepository(db);
	private readonly rooms = new RoomRepository(db);

	constructor(private readonly hub?: RoomWebSocketHub) {}

	async listFriends(userId: string): Promise<FriendsResponse> {
		const [friends, incomingRequests, outgoingRequests] = await Promise.all([
			this.friends.listFriends(userId),
			this.friends.listIncomingRequests(userId),
			this.friends.listOutgoingRequests(userId),
		]);
		const currentMembership = await this.rooms.findMembershipByUserId(userId);

		return {
			friends: friends.map((friend) => toFriendSummary(friend, currentMembership?.roomId ?? null, this.hub)),
			incomingRequests: incomingRequests.map(toFriendRequestSummary),
			outgoingRequests: outgoingRequests.map(toFriendRequestSummary),
		};
	}

	async sendRequest(userId: string, targetUid: string) {
		if (!/^\d{9}$/.test(targetUid)) {
			throw badRequest("Friend UID must be 9 digits");
		}

		const targetUser = await this.friends.findUserByUid(targetUid);

		if (!targetUser) {
			throw notFound("User not found");
		}

		if (targetUser.id === userId) {
			throw badRequest("You cannot add yourself as a friend");
		}

		await db.transaction(async (tx) => {
			const txFriends = this.friends.withClient(tx);
			await txFriends.lockUsersById([userId, targetUser.id]);
			await this.assertCanCreatePendingRequest(txFriends, userId, targetUser.id);
			await txFriends.createRequest({ requesterUserId: userId, receiverUserId: targetUser.id });
		});

		return { ok: true };
	}

	async acceptRequest(userId: string, requestId: string) {
		await db.transaction(async (tx) => {
			const txFriends = this.friends.withClient(tx);
			const request = await txFriends.lockRequestById(requestId);

			if (!request || request.status !== "pending") {
				throw notFound("Friend request not found");
			}

			if (request.receiverUserId !== userId) {
				throw forbidden("You can only accept requests sent to you");
			}

			if (await txFriends.findFriendship(request.requesterUserId, request.receiverUserId)) {
				await txFriends.updateRequestStatus(request.id, "accepted");
				return;
			}

			await txFriends.createFriendship(request.requesterUserId, request.receiverUserId);
			await txFriends.updateRequestStatus(request.id, "accepted");
		});

		return { ok: true };
	}

	async declineRequest(userId: string, requestId: string) {
		await this.updatePendingRequestStatus({
			userId,
			requestId,
			status: "declined",
			expectedUserField: "receiverUserId",
			forbiddenMessage: "You can only decline requests sent to you",
		});

		return { ok: true };
	}

	async cancelRequest(userId: string, requestId: string) {
		await this.updatePendingRequestStatus({
			userId,
			requestId,
			status: "canceled",
			expectedUserField: "requesterUserId",
			forbiddenMessage: "You can only cancel requests you sent",
		});

		return { ok: true };
	}

	async deleteFriend(userId: string, friendUserId: string) {
		if (friendUserId === userId) {
			throw badRequest("Friend user id cannot be your own user id");
		}

		const deleted = await this.friends.deleteFriendship(userId, friendUserId);

		if (!deleted) {
			throw notFound("Friend not found");
		}

		return { ok: true };
	}

	private async assertCanCreatePendingRequest(friends: FriendRepository, userId: string, targetUserId: string) {
		if (await friends.findFriendship(userId, targetUserId)) {
			throw conflict("You are already friends");
		}

		if (await friends.findPendingRequestBetween(userId, targetUserId)) {
			throw conflict("A pending friend request already exists");
		}
	}

	private async updatePendingRequestStatus(input: {
		userId: string;
		requestId: string;
		status: "declined" | "canceled";
		expectedUserField: "requesterUserId" | "receiverUserId";
		forbiddenMessage: string;
	}) {
		await db.transaction(async (tx) => {
			const txFriends = this.friends.withClient(tx);
			const request = await txFriends.lockRequestById(input.requestId);

			if (!request || request.status !== "pending") {
				throw notFound("Friend request not found");
			}

			if (request[input.expectedUserField] !== input.userId) {
				throw forbidden(input.forbiddenMessage);
			}

			await txFriends.updateRequestStatus(input.requestId, input.status);
		});
	}
}

function toFriendSummary(row: FriendRow, currentRoomId: string | null, hub?: RoomWebSocketHub) {
	const onlineRoomId = hub?.getUserRoomId(row.id) ?? null;

	return {
		userId: row.id,
		uid: row.uid,
		cat: {
			id: row.catId,
			name: row.catName,
		},
		createdAt: row.createdAt.toISOString(),
		room: onlineRoomId
			? {
					id: onlineRoomId,
					memberCount: hub?.countRoomUsers(onlineRoomId) ?? 0,
					isCurrent: onlineRoomId === currentRoomId,
				}
			: null,
	};
}

function toFriendRequestSummary(row: FriendRequestRow) {
	return {
		id: row.id,
		status: row.status as FriendRequestStatus,
		user: {
			userId: row.userId,
			uid: row.uid,
			cat: {
				id: row.catId,
				name: row.catName,
			},
		},
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}
