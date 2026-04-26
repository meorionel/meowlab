import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { AuthService } from "./auth.service";

const loginBodySchema = z.object({
	username: z.string().trim().min(1).max(64),
});

export function createAuthRoutes(jwtSecret: string) {
	const authService = new AuthService();

	return new Elysia({ prefix: "/auth" }).use(jwt({ name: "jwt", secret: jwtSecret })).post("/login", async ({ body, jwt }) => {
		const input = loginBodySchema.parse(body);
		return authService.login(input.username, jwt);
	});
}
