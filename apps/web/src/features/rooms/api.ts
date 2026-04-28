import { http } from "../../shared/api/http";
import type { RoomListItem, RoomState } from "./types";

export const listRooms = (token: string) => http.get<RoomListItem[]>("/rooms/", { token });

export const getRoom = (roomId: string, token: string) => http.get<RoomState>(`/rooms/${encodeURIComponent(roomId)}`, { token });

export const joinRoom = (roomId: string, token: string) =>
	http.post<RoomState>(`/rooms/${encodeURIComponent(roomId)}/join`, undefined, { token });

export const leaveRoom = (token: string) => http.post<{ ok?: boolean }>("/rooms/leave", undefined, { token });
