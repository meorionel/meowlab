import { env } from "@/config/env";

import { authStorage } from "../storage/authStorage";
import type { ApiErrorBody } from "./types";

type HttpMethod = "GET" | "POST" | "DELETE";

type RequestOptions = {
	body?: unknown;
	token?: string | null;
};

export class ApiError extends Error {
	status: number;
	code?: string;

	constructor(message: string, status: number, code?: string) {
		super(message);
		this.name = "ApiError";
		this.status = status;
		this.code = code;
	}
}

const request = async <T>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> => {
	const headers = new Headers();
	headers.set("Accept", "application/json");

	if (options.body !== undefined) {
		headers.set("Content-Type", "application/json");
	}

	const token = options.token ?? authStorage.getToken();
	if (token) {
		headers.set("Authorization", `Bearer ${token}`);
	}

	const response = await fetch(`${env.apiBaseUrl}${path}`, {
		method,
		headers,
		body: options.body === undefined ? undefined : JSON.stringify(options.body),
		cache: "no-store",
	});

	const text = await response.text();
	const data = text ? (JSON.parse(text) as ApiErrorBody | T) : null;

	if (!response.ok) {
		const errorBody = data as ApiErrorBody | null;
		throw new ApiError(
			errorBody?.error?.message ?? `Request failed with status ${response.status}`,
			response.status,
			errorBody?.error?.code,
		);
	}

	return data as T;
};

export const http = {
	get: <T>(path: string, options?: RequestOptions) => request<T>("GET", path, options),
	post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "body">) =>
		request<T>("POST", path, { ...options, body }),
	delete: <T>(path: string, options?: RequestOptions) => request<T>("DELETE", path, options),
};
