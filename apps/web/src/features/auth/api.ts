import { http } from "../../shared/api/http";
import type { AuthSession, LoginRequest, MeResponse, RegisterRequest, RegisterResponse } from "./types";

export const login = (body: LoginRequest) => http.post<AuthSession>("/auth/login", body, { token: null });

export const register = (body: RegisterRequest) => http.post<RegisterResponse>("/auth/register", body, { token: null });

export const getMe = (token: string) => http.get<MeResponse>("/me", { token });
