const AUTH_TOKEN_KEY = "meowlab.auth.token";

const canUseStorage = () => typeof window !== "undefined" && Boolean(window.localStorage);

export const authStorage = {
	getToken() {
		if (!canUseStorage()) {
			return null;
		}

		return window.localStorage.getItem(AUTH_TOKEN_KEY);
	},

	setToken(token: string) {
		if (!canUseStorage()) {
			return;
		}

		window.localStorage.setItem(AUTH_TOKEN_KEY, token);
	},

	clear() {
		if (!canUseStorage()) {
			return;
		}

		window.localStorage.removeItem(AUTH_TOKEN_KEY);
	},
};
