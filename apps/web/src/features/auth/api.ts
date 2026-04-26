import { http } from "../../shared/api/http";
import type { AuthSession, LoginRequest, MeResponse } from "./types";

export const login = (body: LoginRequest) => http.post<AuthSession>("/auth/login", body, { token: null });

export const getMe = (token: string) => http.get<MeResponse>("/me", { token });
