import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import { z } from "zod";
import { requireAuth } from "../../shared/auth";
import { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { FriendService } from "./friend.service";

const friendRequestBodySchema = z.object({
	targetUid: z.string().regex(/^\d{9}$/),
});

const requestParamsSchema = z.object({
	requestId: z.string().uuid(),
});

const friendParamsSchema = z.object({
	friendUserId: z.string().uuid(),
});

export function createFriendRoutes(jwtSecret: string, hub: RoomWebSocketHub) {
	const friendService = new FriendService(hub);

	return new Elysia()
		.use(jwt({ name: "jwt", secret: jwtSecret }))
		.group("/friends", (app) =>
			app
				.get("/", async ({ headers, jwt }) => {
					const auth = await requireAuth(headers, jwt);
					return friendService.listFriends(auth.userId);
				})
				.post("/requests", async ({ body, headers, jwt }) => {
					const auth = await requireAuth(headers, jwt);
					const input = friendRequestBodySchema.parse(body);
					return friendService.sendRequest(auth.userId, input.targetUid);
				})
				.post("/requests/:requestId/accept", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { requestId } = requestParamsSchema.parse(params);
					return friendService.acceptRequest(auth.userId, requestId);
				})
				.post("/requests/:requestId/decline", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { requestId } = requestParamsSchema.parse(params);
					return friendService.declineRequest(auth.userId, requestId);
				})
				.post("/requests/:requestId/cancel", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { requestId } = requestParamsSchema.parse(params);
					return friendService.cancelRequest(auth.userId, requestId);
				})
				.delete("/:friendUserId", async ({ headers, jwt, params }) => {
					const auth = await requireAuth(headers, jwt);
					const { friendUserId } = friendParamsSchema.parse(params);
					return friendService.deleteFriend(auth.userId, friendUserId);
				}),
		);
}
