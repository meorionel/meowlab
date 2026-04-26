"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../../shared/api/http";
import { authStorage } from "../../shared/storage/authStorage";
import type { Cat, Room, User } from "../../shared/types/api";
import { getMe, login } from "../auth/api";
import { LoginPanel } from "../auth/LoginPanel";
import { getRoom, joinRoom } from "./api";
import { RoomCanvas } from "./RoomCanvas";
import { RoomToolbar } from "./RoomToolbar";
import type { RoomState } from "./types";
import { useRoomSocket } from "./useRoomSocket";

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
	const [token, setToken] = useState<string | null>(null);
	const [currentUser, setCurrentUser] = useState<User | null>(null);
	const [currentCat, setCurrentCat] = useState<Cat | null>(null);
	const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
	const [roomState, setRoomState] = useState<RoomState | null>(null);
	const [isBooting, setIsBooting] = useState(true);
	const [isLoggingIn, setIsLoggingIn] = useState(false);
	const [isJoining, setIsJoining] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

	const handleTokenExpired = useCallback(() => {
		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentCat(null);
		setCurrentRoom(null);
		setRoomState(null);
		setError("Login expired. Please enter again.");
	}, []);

	const applyRoomState = useCallback((state: RoomState) => {
		setRoomState(state);
		setCurrentRoom({ id: state.roomId, ownerUserId: state.ownerUserId });
		setLastSyncedAt(new Date());
	}, []);

	const { status: socketStatus, lastError: socketError, sendCatMove } = useRoomSocket({
		token,
		roomId: currentRoom?.id ?? null,
		onRoomState: applyRoomState,
		onAuthError: handleTokenExpired,
	});

	useEffect(() => {
		const restoreSession = async () => {
			const storedToken = authStorage.getToken();
			if (!storedToken) {
				setIsBooting(false);
				return;
			}

			try {
				const session = await getMe(storedToken);
				setToken(storedToken);
				setCurrentUser(session.user);
				setCurrentCat(session.cat);
				setCurrentRoom(session.room);

				const state = await getRoom(session.room.id, storedToken);
				applyRoomState(state);
			} catch (restoreError) {
				if (restoreError instanceof ApiError && restoreError.status === 401) {
					handleTokenExpired();
				} else {
					authStorage.clear();
					setError(getErrorMessage(restoreError, "Failed to restore session."));
				}
			} finally {
				setIsBooting(false);
			}
		};

		void restoreSession();
	}, [applyRoomState, handleTokenExpired]);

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
			setToken(session.token);
			setCurrentUser(session.user);
			setCurrentCat(session.cat);
			setCurrentRoom(session.room);

			const state = await getRoom(session.room.id, session.token);
			applyRoomState(state);
		} catch (loginError) {
			setError(getErrorMessage(loginError, "Login failed."));
		} finally {
			setIsLoggingIn(false);
		}
	};

	const handleJoinRoom = async (roomId: string) => {
		const nextRoomId = roomId.trim();
		if (!nextRoomId) {
			setError("roomId cannot be empty.");
			return;
		}

		if (!token) {
			handleTokenExpired();
			return;
		}

		setIsJoining(true);
		setError(null);

		try {
			const state = await joinRoom(nextRoomId, token);
			applyRoomState(state);
		} catch (joinError) {
			if (joinError instanceof ApiError && joinError.status === 401) {
				handleTokenExpired();
			} else {
				setError(getErrorMessage(joinError, "Failed to join room."));
			}
		} finally {
			setIsJoining(false);
		}
	};

	const handleLogout = () => {
		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentCat(null);
		setCurrentRoom(null);
		setRoomState(null);
		setLastSyncedAt(null);
		setError(null);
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

	const membersCount = roomState?.members.length ?? 0;
	const roomTitle = useMemo(() => {
		if (!currentCat) {
			return "tiny focus room";
		}

		return `${currentCat.name}'s room`;
	}, [currentCat]);

	if (isBooting) {
		return (
			<div className="flex min-h-dvh items-center justify-center text-3xl text-[#315227]">
				loading meowlab...
			</div>
		);
	}

	if (!token || !currentUser || !currentRoom) {
		return <LoginPanel error={error} isLoading={isLoggingIn} onLogin={handleLogin} />;
	}

	return (
		<main className="relative min-h-dvh overflow-hidden p-4 sm:p-6">
			<div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#f7ffe8]/75 to-transparent" />

			<div className="relative z-10 flex min-h-[calc(100dvh-2rem)] flex-col gap-4 sm:min-h-[calc(100dvh-3rem)]">
				<header className="flex flex-wrap items-end justify-between gap-3">
					<div>
						<h1 className="pixel-title text-4xl leading-tight text-[#23411f] sm:text-6xl">meowlab</h1>
						<p className="mt-2 text-3xl text-[#4f7a33]">{roomTitle}</p>
					</div>
					<div className="rounded border-3 border-[#23411f] bg-[#f7ffe8] px-4 py-2 text-2xl shadow-[0_4px_0_#23411f]">
						click to move
					</div>
				</header>

				<motion.section
					initial={{ opacity: 0, y: 12 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.25 }}
					className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]"
				>
					<RoomCanvas roomState={roomState} currentUserId={currentUser.id} onMoveCat={handleMoveCat} />

					<div className="pointer-events-none lg:order-last">
						<RoomToolbar
							currentUsername={currentUser.username}
							roomId={currentRoom.id}
							memberCount={membersCount}
							socketStatus={socketStatus}
							lastSyncedAt={lastSyncedAt}
							error={socketError ?? error}
							isJoining={isJoining}
							onJoinRoom={handleJoinRoom}
							onLogout={handleLogout}
						/>
					</div>
				</motion.section>
			</div>
		</main>
	);
};
