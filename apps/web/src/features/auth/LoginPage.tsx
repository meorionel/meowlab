"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "../../shared/api/http";
import { authStorage } from "../../shared/storage/authStorage";
import { login } from "./api";
import { LoginPanel } from "./LoginPanel";

const getErrorMessage = (error: unknown, fallback: string) => {
	if (error instanceof ApiError) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return fallback;
};

export const LoginPage = () => {
	const router = useRouter();
	const [isLoggingIn, setIsLoggingIn] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleLogin = async (username: string) => {
		const trimmedUsername = username.trim();
		if (!trimmedUsername) {
			setError("Username is required.");
			return;
		}

		setIsLoggingIn(true);
		setError(null);

		try {
			const session = await login({ username: trimmedUsername });
			authStorage.setToken(session.token);
			router.replace("/");
		} catch (loginError) {
			setError(getErrorMessage(loginError, "Login failed."));
		} finally {
			setIsLoggingIn(false);
		}
	};

	return <LoginPanel error={error} isLoading={isLoggingIn} onLogin={handleLogin} />;
};
