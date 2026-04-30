import type { RoomMap } from "./room-map";

export type RoomStateMember = {
	userId: string;
	username: string;
	cat: {
		id: string;
		name: string;
		mood: string;
		affection: number;
	};
	position: {
		x: number;
		y: number;
	};
};

export type RoomState = {
	roomId: string;
	ownerUserId: string;
	map: RoomMap;
	members: RoomStateMember[];
};

export type RoomListItem = {
	id: string;
	ownerUserId: string;
	ownerUsername: string;
	memberCount: number;
	isOwner: boolean;
};

export type JoinRoomResult = {
	previousRoomId: string | null;
	previousRoomDeleted: boolean;
	roomState: RoomState;
};

export type LeaveRoomResult = {
	previousRoomId: string | null;
	previousRoomDeleted: boolean;
};
