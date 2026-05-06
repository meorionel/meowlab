import { cors } from "@elysiajs/cors";
import { Elysia } from "elysia";
import { env } from "./config/env";
import { pool } from "./db/client";
import { redis } from "./infra/redis";
import { createAuthRoutes } from "./modules/auth/auth.routes";
import { createFriendRoutes } from "./modules/friends/friend.routes";
import { createRoomRoutes } from "./modules/rooms/room.routes";
import { createTestRoutes } from "./modules/test/test.routes";
import { toHttpError } from "./shared/errors";
import { RoomWebSocketHub } from "./ws/room-ws-hub";
import { createRoomWs } from "./ws/room.ws";

const hub = new RoomWebSocketHub();

const app = new Elysia()
	.use(
		cors({
			origin: env.CORS_ORIGINS,
			credentials: env.CORS_CREDENTIALS,
			allowedHeaders: ["Content-Type", "Authorization"],
			methods: ["GET", "POST", "DELETE", "OPTIONS"],
		}),
	)
	.onError(({ error, set }) => {
		const httpError = toHttpError(error);
		set.status = httpError.statusCode;

		if (httpError.statusCode >= 500 && env.NODE_ENV !== "test") {
			console.error(error);
		}

		return httpError.body;
	})
	.get("/health", () => ({ ok: true }))
	.use(createAuthRoutes(env.JWT_SECRET, hub))
	.use(createTestRoutes())
	.use(createFriendRoutes(env.JWT_SECRET, hub))
	.use(createRoomRoutes(env.JWT_SECRET, hub))
	.use(createRoomWs(env.JWT_SECRET, hub))
	.listen({ hostname: env.HOST, port: env.PORT });

console.log(`Meowlab service is running at http://${env.HOST}:${app.server?.port}`);

process.on("SIGINT", async () => {
	await shutdown();
	process.exit(0);
});

process.on("SIGTERM", async () => {
	await shutdown();
	process.exit(0);
});

async function shutdown() {
	await Promise.allSettled([pool.end(), redis.quit()]);
}
