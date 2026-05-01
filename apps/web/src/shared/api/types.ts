export type ApiErrorBody = {
	error?: {
		code?: string;
		message?: string;
		issues?: unknown[];
	};
};

export type User = {
	id: string;
	email: string;
	uid: string;
};

export type Cat = {
	id: string;
	userId?: string;
	name: string;
	mood: string;
	affection: number;
	createdAt?: string;
	updatedAt?: string;
};

export type Room = {
	id: string;
	ownerUserId: string;
};

export type LoginRequest = {
	email: string;
	password: string;
};

export type RegisterRequest = {
	email: string;
	password: string;
	nickname: string;
};

export type VerifyEmailRequest = {
	token: string;
};

export type OkResponse = {
	ok: true;
};

export type AuthSession = {
	token: string;
	user: User;
	cat: Cat;
	room: Room;
};

export type MeResponse = Omit<AuthSession, "token">;

export type RegisterResponse = Omit<AuthSession, "token" | "room">;

export type CatPosition = {
	x: number;
	y: number;
};

export type RoomMap = {
	tileSize: number;
	terrain: Array<Array<string | null>>;
	objects: Array<Array<string | null>>;
};

export type RoomMember = {
	userId: string;
	uid: string;
	cat: Pick<Cat, "id" | "name" | "mood" | "affection">;
	position?: CatPosition;
};

export type RoomState = {
	roomId: string;
	ownerUserId: string;
	map: RoomMap;
	members: RoomMember[];
};

export type RoomListItem = {
	id: string;
	ownerUserId: string;
	ownerUid: string;
	memberCount: number;
	isOwner: boolean;
};

export type RoomSocketStatus = "connecting" | "connected" | "disconnected";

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

export type FriendRequestStatus = "pending" | "accepted" | "declined" | "canceled";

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

export type ServerRoomMessage =
	| {
			type: "room_state";
			payload: RoomState;
	  }
	| {
			type: "error";
			payload?: {
				message?: string;
			};
	  };
