"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { verifyEmail } from "@/shared/api/auth";
import { ApiError } from "@/shared/api/http";
import { PixelCard, PixelTextButton } from "@/shared/components/pixel";

import styles from "../_components/AuthPanel.module.css";

type VerifyState = "verifying" | "verified" | "failed";

const getErrorMessage = (error: unknown) => {
	if (error instanceof ApiError) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return "邮箱验证失败。";
};

export default function VerifyEmail() {
	const router = useRouter();
	const [state, setState] = useState<VerifyState>("verifying");
	const [message, setMessage] = useState("正在验证邮箱...");

	useEffect(() => {
		const token = new URLSearchParams(window.location.search).get("token")?.trim();

		if (!token) {
			setState("failed");
			setMessage("验证链接无效或已过期。");
			return;
		}

		verifyEmail({ token })
			.then(() => {
				setState("verified");
				setMessage("邮箱验证成功，请登录进入 MeowLab。");
			})
			.catch((error: unknown) => {
				setState("failed");
				setMessage(getErrorMessage(error));
			});
	}, []);

	return (
		<div className="flex min-h-dvh items-center justify-center px-5 py-10">
			<PixelCard className={`${styles.loginCard} w-full max-w-md p-6 sm:p-8`} contentClassName={styles.loginCardContent}>
				<div className="mb-8 text-center">
					<h1 className="pixel-title text-4xl leading-tight sm:text-5xl">MeowLab</h1>
				</div>

				<div className="space-y-5 text-center">
					<p className={state === "failed" ? styles.loginError : styles.loginNotice}>{message}</p>
					<PixelTextButton text="去登录" disabled={state === "verifying"} onClick={() => router.replace("/auth")} />
				</div>
			</PixelCard>
		</div>
	);
}
