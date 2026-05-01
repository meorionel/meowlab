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
	username: string;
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
	identifier: string;
	password: string;
};

export type RegisterRequest = {
	email: string;
	password: string;
	username: string;
	nickname: string;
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
	username: string;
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
	ownerUsername: string;
	memberCount: number;
	isOwner: boolean;
};

export type RoomSocketStatus = "connecting" | "connected" | "disconnected";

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
