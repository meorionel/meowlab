import type { Cat } from "../../shared/types/api";

export type CatPosition = {
	x: number;
	y: number;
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
	members: RoomMember[];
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
