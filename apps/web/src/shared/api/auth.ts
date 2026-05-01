import { http } from "./http";
import type { AuthSession, LoginRequest, MeResponse, OkResponse, RegisterRequest, RegisterResponse, VerifyEmailRequest } from "./types";

export const login = (body: LoginRequest) => http.post<AuthSession>("/auth/login", body, { token: null });

export const register = (body: RegisterRequest) => http.post<RegisterResponse>("/auth/register", body, { token: null });

export const verifyEmail = (body: VerifyEmailRequest) => http.post<OkResponse>("/auth/email/verify", body, { token: null });

export const getMe = (token: string) => http.get<MeResponse>("/me", { token });
