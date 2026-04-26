import type { Cat, Room, User } from "../../shared/types/api";

export type LoginRequest = {
	username: string;
};

export type AuthSession = {
	token: string;
	user: User;
	cat: Cat;
	room: Room;
};

export type MeResponse = Omit<AuthSession, "token">;
