import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { users } from "../db/schema";
import { unauthorized } from "./errors";

export type JwtService = {
	sign(payload: Record<string, unknown>): Promise<string>;
	verify(token?: string): Promise<false | Record<string, unknown>>;
};

export type AuthUser = {
	userId: string;
	uid: string;
	sessionVersion: number;
};

const jwtPayloadSchema = z
	.object({
		sub: z.string().uuid(),
		uid: z.string().regex(/^\d{9}$/),
		sv: z.coerce.number().int().nonnegative(),
	})
	.passthrough();

export function extractBearerToken(headers: Record<string, string | undefined>) {
	const authorization = headers.authorization;

	if (!authorization?.startsWith("Bearer ")) {
		throw unauthorized("Missing bearer token");
	}

	return authorization.slice("Bearer ".length).trim();
}

export async function verifyToken(jwt: JwtService, token: string) {
	const payload = await jwt.verify(token);

	if (!payload) {
		throw unauthorized("Invalid token");
	}

	const parsed = jwtPayloadSchema.safeParse(payload);

	if (!parsed.success) {
		throw unauthorized("Invalid token payload");
	}

	const [user] = await db
		.select({ uid: users.uid, sessionVersion: users.sessionVersion })
		.from(users)
		.where(eq(users.id, parsed.data.sub))
		.limit(1);

	if (!user || user.uid !== parsed.data.uid || user.sessionVersion !== parsed.data.sv) {
		throw unauthorized("Session expired");
	}

	return {
		userId: parsed.data.sub,
		uid: parsed.data.uid,
		sessionVersion: parsed.data.sv,
	} satisfies AuthUser;
}

export async function requireAuth(headers: Record<string, string | undefined>, jwt: JwtService) {
	return verifyToken(jwt, extractBearerToken(headers));
}
