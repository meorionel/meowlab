import { http } from "./http";
import type { FriendsResponse, OkResponse } from "./types";

export const listFriends = (token: string) => http.get<FriendsResponse>("/friends/", { token });

export const sendFriendRequest = (targetUid: string, token: string) =>
	http.post<OkResponse>("/friends/requests", { targetUid }, { token });

export const acceptFriendRequest = (requestId: string, token: string) =>
	http.post<OkResponse>(`/friends/requests/${encodeURIComponent(requestId)}/accept`, undefined, { token });

export const declineFriendRequest = (requestId: string, token: string) =>
	http.post<OkResponse>(`/friends/requests/${encodeURIComponent(requestId)}/decline`, undefined, { token });

export const cancelFriendRequest = (requestId: string, token: string) =>
	http.post<OkResponse>(`/friends/requests/${encodeURIComponent(requestId)}/cancel`, undefined, { token });

export const deleteFriend = (friendUserId: string, token: string) =>
	http.delete<OkResponse>(`/friends/${encodeURIComponent(friendUserId)}`, { token });
