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

export type RoomTile = string | null;
export type RoomBackground = {
	texture: "water";
};
export type RoomRenderLayer = "groundDeco" | "sort" | "top";
export type RoomObjectPart = {
	tileId: string;
	layer: RoomRenderLayer;
	rowOffset?: number;
	columnOffset?: number;
	depthRowOffset?: number;
};
export type RoomObjectCollisionCell = {
	rowOffset: number;
	columnOffset: number;
};
export type RoomObjectDefinition = {
	label: string;
	parts: RoomObjectPart[];
	collision?: RoomObjectCollisionCell[];
};
export type RoomObjectInstance = {
	id: string;
	type: string;
	row: number;
	column: number;
};
export type RoomMap = {
	tileSize: number;
	rows: number;
	columns: number;
	background: RoomBackground;
	terrain: RoomTile[][];
	groundDeco: RoomTile[][];
	collision: boolean[][];
	objects: RoomObjectInstance[];
	objectCatalog: Record<string, RoomObjectDefinition>;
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

export type PomodoroTimerState = {
	userId: string;
	remainingSeconds: number;
	totalSeconds: number;
};

export type ServerRoomMessage =
	| {
			type: "room_state";
			payload: RoomState;
	  }
	| {
			type: "cat_jump";
			payload: {
				userId: string;
			};
	  }
	| {
			type: "pomodoro_timer";
			payload: PomodoroTimerState;
	  }
	| {
			type: "pomodoro_complete";
			payload: {
				userId: string;
			};
	  }
	| {
			type: "pomodoro_stop";
			payload: {
				userId: string;
			};
	  }
	| {
			type: "error";
			payload?: {
				message?: string;
			};
	  }
	| {
			type: "session_replaced";
			payload?: {
				message?: string;
			};
	  };
