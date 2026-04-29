import { Elysia } from "elysia";
import { z } from "zod";
import { env } from "../../config/env";
import { mailer } from "../../infra/mailer";
import { forbidden } from "../../shared/errors";

const sendTestEmailBodySchema = z.object({
	to: z.string().trim().email().max(254),
});

export function createTestRoutes() {
	return new Elysia({ prefix: "/test" })
		.onBeforeHandle(() => {
			if (env.NODE_ENV !== "development") {
				throw forbidden("Test APIs are only available in development");
			}
		})
		.post("/email", async ({ body, set }) => {
			const input = sendTestEmailBodySchema.parse(body);

			try {
				await mailer.sendTestEmail(input.to);
			} catch (error) {
				set.status = 502;
				return {
					ok: false,
					error: {
						code: "EMAIL_DELIVERY_FAILED",
						message: "Failed to send test email",
						details: getMailErrorDetails(error),
					},
				};
			}

			return { ok: true };
		});
}

function getMailErrorDetails(error: unknown) {
	if (!error || typeof error !== "object") {
		return { message: "Unknown mail delivery error" };
	}

	const candidate = error as {
		message?: unknown;
		code?: unknown;
		command?: unknown;
		response?: unknown;
		responseCode?: unknown;
	};

	return {
		message: typeof candidate.message === "string" ? candidate.message : "Unknown mail delivery error",
		code: typeof candidate.code === "string" ? candidate.code : undefined,
		command: typeof candidate.command === "string" ? candidate.command : undefined,
		response: typeof candidate.response === "string" ? candidate.response : undefined,
		responseCode: typeof candidate.responseCode === "number" ? candidate.responseCode : undefined,
	};
}
