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
	members: RoomStateMember[];
};

export type JoinRoomResult = {
	previousRoomId: string | null;
	roomState: RoomState;
};
