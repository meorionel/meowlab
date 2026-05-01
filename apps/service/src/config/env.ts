import { z } from "zod";

const envSchema = z.object({
	PORT: z.coerce.number().int().positive().default(3000),
	HOST: z.string().min(1).default("127.0.0.1"),
	CORS_ORIGINS: z.string().default("*"),
	CORS_CREDENTIALS: z
		.enum(["true", "false"])
		.default("false")
		.transform((value) => value === "true"),
	DATABASE_URL: z.string().url(),
	REDIS_URL: z.string().url().default("redis://localhost:6379"),
	JWT_SECRET: z.string().min(16),
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	SMTP_HOST: z.string().min(1).optional(),
	SMTP_PORT: z.coerce.number().int().positive().default(587),
	SMTP_USER: z.string().min(1).optional(),
	SMTP_PASS: z.string().min(1).optional(),
	SMTP_FROM: z.string().min(1).optional(),
	EMAIL_VERIFICATION_URL: z.string().url().default("http://127.0.0.1:3001/auth/verify-email?token={token}"),
	PASSWORD_RESET_URL: z.string().url().default("http://127.0.0.1:3001/auth/reset-password?token={token}"),
});

const parsedEnv = envSchema.parse(process.env);

export const env = {
	...parsedEnv,
	CORS_ORIGINS: parseCorsOrigins(parsedEnv.CORS_ORIGINS),
};

function parseCorsOrigins(value: string): true | string[] {
	const origins = value
		.split(",")
		.map((origin) => origin.trim())
		.filter(Boolean);

	if (origins.length === 0 || origins.includes("*")) {
		return true;
	}

	return origins;
}
