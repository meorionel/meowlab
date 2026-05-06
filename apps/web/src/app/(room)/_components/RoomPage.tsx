"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getMe } from "@/shared/api/auth";
import {
	acceptFriendRequest,
	cancelFriendRequest,
	declineFriendRequest,
	deleteFriend as deleteFriendApi,
	listFriends,
	sendFriendRequest,
} from "@/shared/api/friends";
import { ApiError } from "@/shared/api/http";
import { getRoom, joinRoom, leaveRoom } from "@/shared/api/rooms";
import type { FriendsResponse, Room, RoomState, User } from "@/shared/api/types";
import { PixelCard, PixelIconButton, PixelTextButton } from "@/shared/components/pixel";
import { authStorage } from "@/shared/storage/authStorage";

import { FriendMenu } from "./FriendMenu";
import { RoomCanvas } from "./RoomCanvas";
import { RoomLoading } from "./RoomLoading";
import { RoomToolbar } from "./RoomToolbar";
import { useRoomSocket } from "../_hooks/useRoomSocket";

const getErrorMessage = (error: unknown, fallback: string) => {
	if (error instanceof ApiError) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return fallback;
};

export const RoomPage = () => {
	const router = useRouter();
	const [token, setToken] = useState<string | null>(null);
	const [currentUser, setCurrentUser] = useState<User | null>(null);
	const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
	const [roomState, setRoomState] = useState<RoomState | null>(null);
	const [catJumpEvent, setCatJumpEvent] = useState<{ userId: string; eventId: number } | null>(null);
	const [friendsData, setFriendsData] = useState<FriendsResponse | null>(null);
	const [isRoomDrawerOpen, setIsRoomDrawerOpen] = useState(false);
	const [isFriendMenuOpen, setIsFriendMenuOpen] = useState(false);
	const [isBooting, setIsBooting] = useState(true);
	const [readyRoomCanvasId, setReadyRoomCanvasId] = useState<string | null>(null);
	const [isJoining, setIsJoining] = useState(false);
	const [isLeavingRoom, setIsLeavingRoom] = useState(false);
	const [isLoadingFriends, setIsLoadingFriends] = useState(false);
	const [isFriendMutationPending, setIsFriendMutationPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [canvasError, setCanvasError] = useState<string | null>(null);
	const [friendError, setFriendError] = useState<string | null>(null);

	const clearSessionState = useCallback(() => {
		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentRoom(null);
		setRoomState(null);
		setFriendsData(null);
		setIsRoomDrawerOpen(false);
		setIsFriendMenuOpen(false);
	}, []);

	const handleTokenExpired = useCallback(() => {
		clearSessionState();
		setError("Login expired. Please enter again.");
		router.replace("/auth");
	}, [clearSessionState, router]);

	const handleSessionReplaced = useCallback(
		(message?: string) => {
			const notice = message ?? "该账号已在其他浏览器登录，本页面将退出。";
			window.alert(notice);
			clearSessionState();
			setError(notice);
			router.replace("/auth");
		},
		[clearSessionState, router],
	);

	const applyRoomState = useCallback((state: RoomState) => {
		setRoomState(state);
		setCurrentRoom({ id: state.roomId, ownerUserId: state.ownerUserId });
	}, []);

	const handleCatJumpEvent = useCallback((userId: string) => {
		setCatJumpEvent((current) => ({
			userId,
			eventId: (current?.eventId ?? 0) + 1,
		}));
	}, []);

	const { lastError: socketError, sendCatMove, sendCatJump } = useRoomSocket({
		token,
		roomId: currentRoom?.id ?? null,
		onRoomState: applyRoomState,
		onCatJump: handleCatJumpEvent,
		onAuthError: handleTokenExpired,
		onSessionReplaced: handleSessionReplaced,
	});

	const loadFriendsData = useCallback(
		async (authToken: string) => {
			setIsLoadingFriends(true);

			try {
				setFriendsData(await listFriends(authToken));
			} catch (friendsError) {
				if (friendsError instanceof ApiError && friendsError.status === 401) {
					handleTokenExpired();
				} else {
					setFriendError(getErrorMessage(friendsError, "Failed to load friends."));
				}
			} finally {
				setIsLoadingFriends(false);
			}
		},
		[handleTokenExpired],
	);

	useEffect(() => {
		const restoreSession = async () => {
			const storedToken = authStorage.getToken();
			if (!storedToken) {
				setIsBooting(false);
				router.replace("/auth");
				return;
			}

			try {
				const session = await getMe(storedToken);
				setToken(storedToken);
				setCurrentUser(session.user);
				setCurrentRoom(session.room);

				const state = await getRoom(session.room.id, storedToken);
				applyRoomState(state);
			} catch (restoreError) {
				if (restoreError instanceof ApiError && restoreError.status === 401) {
					handleTokenExpired();
				} else {
					clearSessionState();
					setError(getErrorMessage(restoreError, "Failed to restore session."));
					router.replace("/auth");
				}
			} finally {
				setIsBooting(false);
			}
		};

		void restoreSession();
	}, [applyRoomState, clearSessionState, handleTokenExpired, router]);

	const handleJoinFriendRoom = async (roomId: string) => {
		const nextRoomId = roomId.trim();
		if (!nextRoomId) {
			setFriendError("roomId cannot be empty.");
			return;
		}

		if (!token) {
			handleTokenExpired();
			return;
		}

		setIsJoining(true);
		setFriendError(null);
		setError(null);

		try {
			const state = await joinRoom(nextRoomId, token);
			applyRoomState(state);
			setIsFriendMenuOpen(false);
		} catch (joinError) {
			if (joinError instanceof ApiError && joinError.status === 401) {
				handleTokenExpired();
			} else {
				setFriendError(getErrorMessage(joinError, "Failed to join friend's room."));
			}
		} finally {
			setIsJoining(false);
		}
	};

	const handleLeaveRoom = async () => {
		if (!token) {
			handleTokenExpired();
			return;
		}

		setIsLeavingRoom(true);
		setError(null);

		try {
			await leaveRoom(token);
			const session = await getMe(token);
			setCurrentUser(session.user);
			setCurrentRoom(session.room);
			const state = await getRoom(session.room.id, token);
			applyRoomState(state);
			setIsRoomDrawerOpen(false);
		} catch (leaveError) {
			if (leaveError instanceof ApiError && leaveError.status === 401) {
				handleTokenExpired();
			} else {
				setError(getErrorMessage(leaveError, "Failed to leave room."));
			}
		} finally {
			setIsLeavingRoom(false);
		}
	};

	const handleOpenRooms = () => {
		setIsRoomDrawerOpen(true);
		setIsFriendMenuOpen(false);
	};

	const handleOpenFriends = () => {
		setIsFriendMenuOpen(true);
		setIsRoomDrawerOpen(false);
		setFriendError(null);

		if (token) {
			void loadFriendsData(token);
		}
	};

	const runFriendMutation = async (action: (authToken: string) => Promise<unknown>) => {
		if (!token) {
			handleTokenExpired();
			return;
		}

		setIsFriendMutationPending(true);
		setFriendError(null);

		try {
			await action(token);
			await loadFriendsData(token);
		} catch (mutationError) {
			if (mutationError instanceof ApiError && mutationError.status === 401) {
				handleTokenExpired();
			} else {
				setFriendError(getErrorMessage(mutationError, "Friend action failed."));
			}
		} finally {
			setIsFriendMutationPending(false);
		}
	};

	const handleMoveCat = useCallback(
		(x: number, y: number) => {
			if (!currentUser) {
				return;
			}

			setRoomState((state) => {
				if (!state) {
					return state;
				}

				return {
					...state,
					members: state.members.map((member) =>
						member.userId === currentUser.id
							? {
									...member,
									position: { x, y },
								}
							: member,
					),
				};
			});

			sendCatMove(x, y);
		},
		[currentUser, sendCatMove],
	);

	const handleJumpCat = useCallback(() => {
		if (!currentUser) {
			return false;
		}

		return sendCatJump();
	}, [currentUser, sendCatJump]);

	const members = roomState?.members ?? [];
	const roomId = roomState?.roomId ?? null;
	const isRoomCanvasReady = Boolean(roomId && readyRoomCanvasId === roomId);
	const isLoadingRoom = isBooting || (!canvasError && !isRoomCanvasReady);

	if (isBooting) {
		return <RoomLoading />;
	}

	if (!token || !currentUser || !currentRoom) {
		return (
			<main className="flex min-h-dvh items-center justify-center px-4">
				<PixelCard className="max-w-md rounded-lg p-6 text-center">
					<p className="text-3xl text-[#23411f]">{error ?? "Please log in to enter MeowLab."}</p>
					<PixelTextButton className="mt-5 text-2xl" onClick={() => router.replace("/auth")} text="go to login" />
				</PixelCard>
			</main>
		);
	}

	return (
		<main className="relative h-dvh min-h-[520px] overflow-hidden bg-[#b8e986]">
			<motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="absolute inset-0">
				<RoomCanvas
					roomState={roomState}
					currentUserId={currentUser.id}
					catJumpEvent={catJumpEvent}
					onMoveCat={handleMoveCat}
					onJumpCat={handleJumpCat}
					onReady={(readyRoomId) => {
						setCanvasError(null);
						setReadyRoomCanvasId(readyRoomId);
					}}
					onError={(message) => setCanvasError(message)}
				/>
			</motion.section>

			{isLoadingRoom ? (
				<RoomLoading fullscreen={false} className="absolute inset-0 z-30" />
			) : null}

			<div className="absolute right-1.5 top-1.5 z-20 flex items-center sm:right-4 sm:top-4">
				<PixelIconButton
					type="button"
					onClick={handleOpenFriends}
					aria-label="open friends"
					spriteName="friend.png"
					spritePath="/game/ui/button"
					title="friends"
				/>
				<PixelIconButton
					type="button"
					onClick={handleOpenRooms}
					aria-label="open rooms"
					spriteName="house_button.png"
					spritePath="/game/ui/button"
					title="rooms"
				/>
			</div>

			<FriendMenu
				currentRoomId={currentRoom.id}
				currentUid={currentUser.uid}
				error={friendError}
				friendsData={friendsData}
				isBusy={isFriendMutationPending}
				isJoining={isJoining}
				isLoading={isLoadingFriends}
				isOpen={isFriendMenuOpen}
				onAcceptRequest={(requestId) => runFriendMutation((authToken) => acceptFriendRequest(requestId, authToken))}
				onAddFriend={(targetUid) => runFriendMutation((authToken) => sendFriendRequest(targetUid, authToken))}
				onCancelRequest={(requestId) => runFriendMutation((authToken) => cancelFriendRequest(requestId, authToken))}
				onClose={() => setIsFriendMenuOpen(false)}
				onDeclineRequest={(requestId) => runFriendMutation((authToken) => declineFriendRequest(requestId, authToken))}
				onDeleteFriend={(friendUserId) => runFriendMutation((authToken) => deleteFriendApi(friendUserId, authToken))}
				onJoinFriendRoom={handleJoinFriendRoom}
			/>

			<RoomToolbar
				canLeaveRoom={currentRoom.ownerUserId !== currentUser.id}
				error={canvasError ?? socketError ?? error}
				isOpen={isRoomDrawerOpen}
				isLeavingRoom={isLeavingRoom}
				members={members}
				onClose={() => setIsRoomDrawerOpen(false)}
				onLeaveRoom={handleLeaveRoom}
			/>
		</main>
	);
};
