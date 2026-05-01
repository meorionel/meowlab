export type FriendRequestStatus = "pending" | "accepted" | "declined" | "canceled";

export type FriendUserSummary = {
	userId: string;
	uid: string;
	cat: {
		id: string;
		name: string;
	};
};

export type FriendSummary = FriendUserSummary & {
	createdAt: string;
	room: {
		id: string;
		memberCount: number;
		isCurrent: boolean;
	} | null;
};

export type FriendRequestSummary = {
	id: string;
	status: FriendRequestStatus;
	user: FriendUserSummary;
	createdAt: string;
	updatedAt: string;
};

export type FriendsResponse = {
	friends: FriendSummary[];
	incomingRequests: FriendRequestSummary[];
	outgoingRequests: FriendRequestSummary[];
};
