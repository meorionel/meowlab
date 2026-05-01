import { createTransport } from "nodemailer";
import { env } from "../config/env";

type MailerConfig = {
	host?: string;
	port: number;
	user?: string;
	pass?: string;
	from?: string;
};

export class Mailer {
	constructor(private readonly config: MailerConfig) {}

	isConfigured() {
		return Boolean(this.config.host && this.config.from);
	}

	async sendTestEmail(to: string) {
		const transporter = this.createTransporter();
		const sentAt = new Date().toISOString();

		await transporter.sendMail({
			from: this.config.from!,
			to,
			subject: "Meowlab SMTP test",
			text: [
				"This is a Meowlab SMTP test email.",
				"",
				`Sent at: ${sentAt}`,
				"",
				"If you received this email, SMTP delivery is configured correctly.",
			].join("\n"),
			html: [
				"<p>This is a Meowlab SMTP test email.</p>",
				`<p>Sent at: <strong>${escapeHtml(sentAt)}</strong></p>`,
				"<p>If you received this email, SMTP delivery is configured correctly.</p>",
			].join(""),
		});
	}

	async sendPasswordResetEmail(to: string, resetUrl: string) {
		const transporter = this.createTransporter();

		await transporter.sendMail({
			from: this.config.from!,
			to,
			subject: "Reset your Meowlab password",
			text: [
				"Someone requested a password reset for your Meowlab account.",
				"",
				`Open this link within 30 minutes to set a new password: ${resetUrl}`,
				"",
				"If you did not request this, you can ignore this email.",
			].join("\n"),
			html: [
				"<p>Someone requested a password reset for your Meowlab account.</p>",
				`<p><a href="${escapeHtml(resetUrl)}">Reset your password</a></p>`,
				"<p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>",
			].join(""),
		});
	}

	async sendEmailVerificationEmail(to: string, verificationUrl: string) {
		const transporter = this.createTransporter();

		await transporter.sendMail({
			from: this.config.from!,
			to,
			subject: "Verify your Meowlab email",
			text: [
				"Welcome to Meowlab.",
				"",
				`Open this link within 24 hours to verify your email: ${verificationUrl}`,
				"",
				"If you did not create a Meowlab account, you can ignore this email.",
			].join("\n"),
			html: [
				"<p>Welcome to Meowlab.</p>",
				`<p><a href="${escapeHtml(verificationUrl)}">Verify your email</a></p>`,
				"<p>This link expires in 24 hours. If you did not create a Meowlab account, you can ignore this email.</p>",
			].join(""),
		});
	}

	private createTransporter() {
		if (!this.isConfigured()) {
			throw new Error("SMTP_HOST and SMTP_FROM must be configured before sending emails");
		}

		const auth = this.config.user && this.config.pass ? { user: this.config.user, pass: this.config.pass } : undefined;

		return createTransport({
			host: this.config.host,
			port: this.config.port,
			secure: this.config.port === 465,
			auth,
		});
	}
}

export const mailer = new Mailer({
	host: env.SMTP_HOST,
	port: env.SMTP_PORT,
	user: env.SMTP_USER,
	pass: env.SMTP_PASS,
	from: env.SMTP_FROM,
});

function escapeHtml(value: string) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}
