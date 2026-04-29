"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { login, register } from "@/shared/api/auth";
import { ApiError } from "@/shared/api/http";
import type { LoginRequest, RegisterRequest } from "@/shared/api/types";
import { authStorage } from "@/shared/storage/authStorage";

import { AuthPanel } from "./AuthPanel";

const getErrorMessage = (error: unknown, fallback: string) => {
	if (error instanceof ApiError) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return fallback;
};

export const AuthPage = () => {
	const router = useRouter();
	const [isLoggingIn, setIsLoggingIn] = useState(false);
	const [mode, setMode] = useState<"login" | "register">("login");
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const handleModeChange = (nextMode: "login" | "register") => {
		setMode(nextMode);
		setError(null);
		setNotice(null);
	};

	const handleLogin = async ({ identifier, password }: LoginRequest) => {
		const trimmedIdentifier = identifier.trim();
		if (!trimmedIdentifier) {
			setError("请输入邮箱或用户名。");
			return;
		}

		if (!password) {
			setError("请输入密码。");
			return;
		}

		setIsLoggingIn(true);
		setError(null);
		setNotice(null);

		try {
			const session = await login({ identifier: trimmedIdentifier, password });
			authStorage.setToken(session.token);
			router.replace("/");
		} catch (loginError) {
			setError(getErrorMessage(loginError, "登录失败。"));
		} finally {
			setIsLoggingIn(false);
		}
	};

	const handleRegister = async ({ email, username, nickname, password }: RegisterRequest) => {
		const trimmedEmail = email.trim();
		const trimmedUsername = username.trim();
		const trimmedNickname = nickname.trim();

		if (!trimmedEmail) {
			setError("请输入邮箱。");
			return false;
		}

		if (!trimmedUsername) {
			setError("请输入用户名。");
			return false;
		}

		if (!trimmedNickname) {
			setError("请输入小猫名字。");
			return false;
		}

		if (!password) {
			setError("请输入密码。");
			return false;
		}

		if (password.length < 8) {
			setError("密码至少需要 8 位。");
			return false;
		}

		setIsLoggingIn(true);
		setError(null);
		setNotice(null);

		try {
			await register({
				email: trimmedEmail,
				username: trimmedUsername,
				nickname: trimmedNickname,
				password,
			});
			setMode("login");
			setNotice("注册成功，请登录进入 MeowLab。");
			return true;
		} catch (registerError) {
			setError(getErrorMessage(registerError, "注册失败。"));
			return false;
		} finally {
			setIsLoggingIn(false);
		}
	};

	return <AuthPanel error={error} notice={notice} isLoading={isLoggingIn} mode={mode} onModeChange={handleModeChange} onLogin={handleLogin} onRegister={handleRegister} />;
};
