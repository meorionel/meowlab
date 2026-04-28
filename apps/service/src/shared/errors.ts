import { ZodError } from "zod";

export type ErrorCode = "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "ROOM_FULL" | "INTERNAL_ERROR";

export class AppError extends Error {
	constructor(
		public readonly statusCode: number,
		public readonly code: ErrorCode,
		message: string,
	) {
		super(message);
		this.name = "AppError";
	}
}

export const badRequest = (message: string) => new AppError(400, "BAD_REQUEST", message);

export const unauthorized = (message = "Unauthorized") => new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message: string) => new AppError(403, "FORBIDDEN", message);

export const notFound = (message: string) => new AppError(404, "NOT_FOUND", message);

export const conflict = (message: string) => new AppError(409, "CONFLICT", message);

export const roomFull = (message = "Room is full") => new AppError(409, "ROOM_FULL", message);

export const toHttpError = (error: unknown) => {
	if (error instanceof AppError) {
		return {
			statusCode: error.statusCode,
			body: {
				error: {
					code: error.code,
					message: error.message,
				},
			},
		};
	}

	if (error instanceof ZodError) {
		return {
			statusCode: 400,
			body: {
				error: {
					code: "BAD_REQUEST",
					message: "Invalid request",
					issues: error.issues,
				},
			},
		};
	}

	return {
		statusCode: 500,
		body: {
			error: {
				code: "INTERNAL_ERROR",
				message: "Internal server error",
			},
		},
	};
};
