import { z } from "zod";
import { unauthorized } from "./errors";

export type JwtService = {
	sign(payload: Record<string, unknown>): Promise<string>;
	verify(token?: string): Promise<false | Record<string, unknown>>;
};

export type AuthUser = {
	userId: string;
	username: string;
};

const jwtPayloadSchema = z
	.object({
		sub: z.string().uuid(),
		username: z.string().min(1),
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

	return {
		userId: parsed.data.sub,
		username: parsed.data.username,
	} satisfies AuthUser;
}

export async function requireAuth(headers: Record<string, string | undefined>, jwt: JwtService) {
	return verifyToken(jwt, extractBearerToken(headers));
}
