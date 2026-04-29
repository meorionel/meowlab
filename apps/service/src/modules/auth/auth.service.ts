import { createHash, randomBytes } from "node:crypto";
import { env } from "../../config/env";
import { db } from "../../db/client";
import { mailer } from "../../infra/mailer";
import type { JwtService } from "../../shared/auth";
import { badRequest, conflict, unauthorized } from "../../shared/errors";
import { RoomService } from "../rooms/room.service";
import { UserRepository } from "../users/user.repository";
import { EMAIL_VERIFICATION_PURPOSES, EmailVerificationRepository } from "./email-verification.repository";

const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

type RegisterInput = {
	email: string;
	password: string;
	username: string;
	nickname: string;
};

type LoginInput = {
	identifier: string;
	password: string;
};

type ForgotPasswordInput = {
	email: string;
};

type ResetPasswordInput = {
	token: string;
	password: string;
};

export class AuthService {
	private readonly users = new UserRepository(db);
	private readonly rooms = new RoomService();
	private readonly emailVerifications = new EmailVerificationRepository(db);

	async register(input: RegisterInput) {
		const existingEmail = await this.users.findByEmail(input.email);

		if (existingEmail) {
			throw conflict("Email is already registered");
		}

		const existingUsername = await this.users.findByUsername(input.username);

		if (existingUsername) {
			throw conflict("Username is already registered");
		}

		const passwordHash = await Bun.password.hash(input.password);

		try {
			const result = await db.transaction(async (tx) => {
				return this.users.withClient(tx).createUserWithCat({
					email: input.email,
					username: input.username,
					passwordHash,
					catName: input.nickname,
				});
			});

			return {
				user: {
					id: result.user.id,
					email: result.user.email,
					username: result.user.username,
				},
				cat: result.cat,
			};
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw conflict("Email or username is already registered");
			}

			throw error;
		}
	}

	async login(input: LoginInput, jwt: JwtService) {
		const user = await this.users.findByIdentifier(input.identifier);

		if (!user) {
			throw unauthorized("Invalid credentials");
		}

		const passwordMatches = await Bun.password.verify(input.password, user.passwordHash);

		if (!passwordMatches) {
			throw unauthorized("Invalid credentials");
		}

		const me = await this.rooms.getMe(user.id);
		const token = await jwt.sign({
			sub: user.id,
			username: user.username,
		});

		return {
			token,
			user: {
				id: user.id,
				email: user.email,
				username: user.username,
			},
			cat: me.cat,
			room: me.room,
		};
	}

	async forgotPassword(input: ForgotPasswordInput) {
		const user = await this.users.findByEmail(input.email);

		if (!user) {
			return { ok: true };
		}

		const token = createResetToken();
		const tokenHash = hashToken(token);
		const now = new Date();
		const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS);

		await db.transaction(async (tx) => {
			const verifications = this.emailVerifications.withClient(tx);
			await verifications.consumeOutstandingForUser({
				userId: user.id,
				purpose: EMAIL_VERIFICATION_PURPOSES.PASSWORD_RESET,
				consumedAt: now,
			});
			await verifications.create({
				purpose: EMAIL_VERIFICATION_PURPOSES.PASSWORD_RESET,
				email: user.email,
				userId: user.id,
				tokenHash,
				expiresAt,
			});
		});

		const resetUrl = buildPasswordResetUrl(token);

		try {
			await mailer.sendPasswordResetEmail(user.email, resetUrl);
		} catch (error) {
			if (env.NODE_ENV !== "test") {
				console.error("Failed to send password reset email", error);
			}
		}

		return { ok: true };
	}

	async resetPassword(input: ResetPasswordInput) {
		const tokenHash = hashToken(input.token);
		const passwordHash = await Bun.password.hash(input.password);
		const now = new Date();

		await db.transaction(async (tx) => {
			const verifications = this.emailVerifications.withClient(tx);
			const users = this.users.withClient(tx);
			const verification = await verifications.consumeValidToken({
				tokenHash,
				purpose: EMAIL_VERIFICATION_PURPOSES.PASSWORD_RESET,
				consumedAt: now,
			});

			if (!verification) {
				throw badRequest("Password reset token is invalid or expired");
			}

			const user = await users.updatePasswordHash(verification.userId, passwordHash);

			if (!user) {
				throw badRequest("Password reset token is invalid or expired");
			}
		});

		return { ok: true };
	}
}

function isUniqueViolation(error: unknown) {
	return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

function createResetToken() {
	return randomBytes(32).toString("base64url");
}

function hashToken(token: string) {
	return createHash("sha256").update(token).digest("hex");
}

function buildPasswordResetUrl(token: string) {
	const encodedToken = encodeURIComponent(token);

	if (env.PASSWORD_RESET_URL.includes("{token}")) {
		return env.PASSWORD_RESET_URL.replace("{token}", encodedToken);
	}

	const url = new URL(env.PASSWORD_RESET_URL);
	url.searchParams.set("token", token);

	return url.toString();
}
