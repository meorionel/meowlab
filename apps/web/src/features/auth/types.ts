import type { Cat, Room, User } from "../../shared/types/api";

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
