import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { AuthService } from "./auth.service";

const loginBodySchema = z.object({
	identifier: z.string().trim().min(1).max(254),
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
	username: z.string().trim().min(1).max(64),
	nickname: z.string().trim().min(1).max(64),
});

export function createAuthRoutes(jwtSecret: string) {
	const authService = new AuthService();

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
		});
}
