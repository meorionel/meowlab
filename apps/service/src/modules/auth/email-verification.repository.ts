import { and, eq, gt, isNull } from "drizzle-orm";
import type { DbClient } from "../../db/client";
import { emailVerifications, type EmailVerification } from "../../db/schema";

export const EMAIL_VERIFICATION_PURPOSES = {
	EMAIL_VERIFICATION: "email_verification",
	PASSWORD_RESET: "password_reset",
} as const;

export type EmailVerificationPurpose = (typeof EMAIL_VERIFICATION_PURPOSES)[keyof typeof EMAIL_VERIFICATION_PURPOSES];

type CreateEmailVerificationInput = {
	purpose: EmailVerificationPurpose;
	email: string;
	userId: string;
	tokenHash: string;
	expiresAt: Date;
};

export class EmailVerificationRepository {
	constructor(private readonly db: DbClient) {}

	withClient(db: DbClient) {
		return new EmailVerificationRepository(db);
	}

	async create(input: CreateEmailVerificationInput): Promise<EmailVerification> {
		const [created] = await this.db.insert(emailVerifications).values(input).returning();

		return created!;
	}

	async consumeOutstandingForUser(input: { userId: string; purpose: EmailVerificationPurpose; consumedAt: Date }) {
		await this.db
			.update(emailVerifications)
			.set({ consumedAt: input.consumedAt })
			.where(
				and(
					eq(emailVerifications.userId, input.userId),
					eq(emailVerifications.purpose, input.purpose),
					isNull(emailVerifications.consumedAt),
				),
			);
	}

	async consumeValidToken(input: { tokenHash: string; purpose: EmailVerificationPurpose; consumedAt: Date }): Promise<EmailVerification | null> {
		const [verification] = await this.db
			.update(emailVerifications)
			.set({ consumedAt: input.consumedAt })
			.where(
				and(
					eq(emailVerifications.tokenHash, input.tokenHash),
					eq(emailVerifications.purpose, input.purpose),
					isNull(emailVerifications.consumedAt),
					gt(emailVerifications.expiresAt, input.consumedAt),
				),
			)
			.returning();

		return verification ?? null;
	}
}
