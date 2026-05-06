import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import type { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { AuthService } from "./auth.service";

const loginBodySchema = z.object({
	email: z
		.string()
		.trim()
		.email()
		.max(254)
		.transform((email) => email.toLowerCase()),
	password: z.string().min(8).max(128),
});

const registerBodySchema = z.object({
	email: z
		.string()
		.trim()
		.email()
		.max(254)
		.transform((email) => email.toLowerCase()),
	password: z.string().min(8).max(128),
	nickname: z.string().trim().min(1).max(64),
});

const forgotPasswordBodySchema = z.object({
	email: z
		.string()
		.trim()
		.email()
		.max(254)
		.transform((email) => email.toLowerCase()),
});

const resetPasswordBodySchema = z.object({
	token: z.string().trim().min(1).max(512),
	password: z.string().min(8).max(128),
});

const verifyEmailBodySchema = z.object({
	token: z.string().trim().min(1).max(512),
});

export function createAuthRoutes(jwtSecret: string, hub: RoomWebSocketHub) {
	const authService = new AuthService(hub);

	return new Elysia({ prefix: "/auth" })
		.use(jwt({ name: "jwt", secret: jwtSecret }))
		.post("/register", async ({ body, set }) => {
			const input = registerBodySchema.parse(body);
			const result = await authService.register(input);
			set.status = 201;
			return result;
		})
		.post("/login", async ({ body, jwt }) => {
			const input = loginBodySchema.parse(body);
			return authService.login(input, jwt);
		})
		.post("/password/forgot", async ({ body, set }) => {
			const input = forgotPasswordBodySchema.parse(body);
			const result = await authService.forgotPassword(input);
			set.status = 202;
			return result;
		})
		.post("/password/reset", async ({ body }) => {
			const input = resetPasswordBodySchema.parse(body);
			return authService.resetPassword(input);
		})
		.post("/email/verify", async ({ body }) => {
			const input = verifyEmailBodySchema.parse(body);
			return authService.verifyEmail(input);
		});
}
