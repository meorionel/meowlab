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
