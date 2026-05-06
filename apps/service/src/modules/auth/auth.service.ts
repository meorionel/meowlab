import { createHash, randomBytes } from "node:crypto";
import { env } from "../../config/env";
import { db } from "../../db/client";
import { mailer } from "../../infra/mailer";
import type { JwtService } from "../../shared/auth";
import { badRequest, conflict, unauthorized } from "../../shared/errors";
import { cleanupRemovedConnections } from "../../ws/room-presence";
import type { RoomWebSocketHub } from "../../ws/room-ws-hub";
import { RoomService } from "../rooms/room.service";
import { UserRepository } from "../users/user.repository";
import { EMAIL_VERIFICATION_PURPOSES, EmailVerificationRepository } from "./email-verification.repository";

const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const EMAIL_VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

type RegisterInput = {
	email: string;
	password: string;
	nickname: string;
};

type LoginInput = {
	email: string;
	password: string;
};

type ForgotPasswordInput = {
	email: string;
};

type ResetPasswordInput = {
	token: string;
	password: string;
};

type VerifyEmailInput = {
	token: string;
};

export class AuthService {
	private readonly users = new UserRepository(db);
	private readonly rooms: RoomService;
	private readonly emailVerifications = new EmailVerificationRepository(db);

	constructor(private readonly hub?: RoomWebSocketHub) {
		this.rooms = new RoomService(hub);
	}

	async register(input: RegisterInput) {
		const existingEmail = await this.users.findByEmail(input.email);

		if (existingEmail) {
			throw conflict("Email is already registered");
		}

		if (env.NODE_ENV === "production" && !mailer.isConfigured()) {
			throw new Error("SMTP_HOST and SMTP_FROM must be configured before registering users");
		}

		const passwordHash = await Bun.password.hash(input.password);
		const verificationToken = createResetToken();
		const tokenHash = hashToken(verificationToken);
		const now = new Date();
		const expiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TOKEN_TTL_MS);

		try {
			const result = await db.transaction(async (tx) => {
				const users = this.users.withClient(tx);
				const verifications = this.emailVerifications.withClient(tx);
				const created = await users.createUserWithCat({
					email: input.email,
					passwordHash,
					catName: input.nickname,
				});

				await verifications.create({
					purpose: EMAIL_VERIFICATION_PURPOSES.EMAIL_VERIFICATION,
					email: created.user.email,
					userId: created.user.id,
					tokenHash,
					expiresAt,
				});

				return created;
			});

			const verificationUrl = buildTokenUrl(env.EMAIL_VERIFICATION_URL, verificationToken);

			try {
				if (mailer.isConfigured()) {
					await mailer.sendEmailVerificationEmail(result.user.email, verificationUrl);
				} else if (env.NODE_ENV !== "production") {
					console.info(`Email verification link for ${result.user.email}: ${verificationUrl}`);
				}
			} catch (error) {
				if (env.NODE_ENV !== "test") {
					console.error("Failed to send email verification email", error);
				}
			}

			return {
				user: {
					id: result.user.id,
					email: result.user.email,
					uid: result.user.uid,
				},
				cat: result.cat,
			};
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw conflict("Email is already registered");
			}

			throw error;
		}
	}

	async login(input: LoginInput, jwt: JwtService) {
		const user = await this.users.findByEmail(input.email);

		if (!user) {
			throw unauthorized("Invalid credentials");
		}

		const passwordMatches = await Bun.password.verify(input.password, user.passwordHash);

		if (!passwordMatches) {
			throw unauthorized("Invalid credentials");
		}

		if (!user.emailVerifiedAt) {
			throw unauthorized("Please verify your email before logging in");
		}

		const sessionUser = await this.users.incrementSessionVersion(user.id);

		if (!sessionUser) {
			throw unauthorized("Invalid credentials");
		}

		if (this.hub) {
			const removedConnections = this.hub.replaceUserSession(user.id);
			if (removedConnections.length > 0) {
				await cleanupRemovedConnections(this.hub, this.rooms, removedConnections);
			}
		}

		const me = await this.rooms.getMe(user.id);
		const token = await jwt.sign({
			sub: user.id,
			uid: user.uid,
			sv: sessionUser.sessionVersion,
		});

		return {
			token,
			user: {
				id: user.id,
				email: user.email,
				uid: user.uid,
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

	async verifyEmail(input: VerifyEmailInput) {
		const tokenHash = hashToken(input.token);
		const now = new Date();

		await db.transaction(async (tx) => {
			const verifications = this.emailVerifications.withClient(tx);
			const users = this.users.withClient(tx);
			const verification = await verifications.consumeValidToken({
				tokenHash,
				purpose: EMAIL_VERIFICATION_PURPOSES.EMAIL_VERIFICATION,
				consumedAt: now,
			});

			if (!verification) {
				throw badRequest("Email verification token is invalid or expired");
			}

			const user = await users.markEmailVerified(verification.userId, now);

			if (!user) {
				throw badRequest("Email verification token is invalid or expired");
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
	return buildTokenUrl(env.PASSWORD_RESET_URL, token);
}

function buildTokenUrl(template: string, token: string) {
	const encodedToken = encodeURIComponent(token);

	if (template.includes("{token}")) {
		return template.replace("{token}", encodedToken);
	}

	const url = new URL(template);
	url.searchParams.set("token", token);

	return url.toString();
}
