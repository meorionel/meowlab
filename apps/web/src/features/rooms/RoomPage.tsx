"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ApiError } from "../../shared/api/http";
import { authStorage } from "../../shared/storage/authStorage";
import checkerboardStyles from "../../shared/styles/checkerboard.module.css";
import type { Room, User } from "../../shared/types/api";
import { getMe, login } from "../auth/api";
import { LoginPanel } from "../auth/LoginPanel";
import { getRoom, joinRoom, leaveRoom, listRooms } from "./api";
import { RoomCanvas } from "./RoomCanvas";
import styles from "./RoomPage.module.css";
import { RoomToolbar } from "./RoomToolbar";
import type { RoomListItem, RoomState } from "./types";
import { useRoomSocket } from "./useRoomSocket";

const DEBUG_LOADING_STORAGE_KEY = "meowlab.debug.isLoading";

const getErrorMessage = (error: unknown, fallback: string) => {
	if (error instanceof ApiError) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return fallback;
};

const getDebugLoading = () => {
	if (typeof window === "undefined") {
		return false;
	}

	return window.localStorage.getItem(DEBUG_LOADING_STORAGE_KEY) === "true";
};

const subscribeDebugLoading = (onStoreChange: () => void) => {
	if (typeof window === "undefined") {
		return () => {};
	}

	const handleStorage = (event: StorageEvent) => {
		if (event.key === DEBUG_LOADING_STORAGE_KEY) {
			onStoreChange();
		}
	};

	window.addEventListener("storage", handleStorage);
	return () => window.removeEventListener("storage", handleStorage);
};

const getServerDebugLoading = () => false;

export const RoomPage = () => {
	const [token, setToken] = useState<string | null>(null);
	const [currentUser, setCurrentUser] = useState<User | null>(null);
	const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
	const [roomState, setRoomState] = useState<RoomState | null>(null);
	const [rooms, setRooms] = useState<RoomListItem[]>([]);
	const [isRoomDrawerOpen, setIsRoomDrawerOpen] = useState(false);
	const [isBooting, setIsBooting] = useState(true);
	const [isLoggingIn, setIsLoggingIn] = useState(false);
	const [isJoining, setIsJoining] = useState(false);
	const [isLoadingRooms, setIsLoadingRooms] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const isDebugLoading = useSyncExternalStore(subscribeDebugLoading, getDebugLoading, getServerDebugLoading);

	const handleTokenExpired = useCallback(() => {
		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentRoom(null);
		setRoomState(null);
		setRooms([]);
		setIsRoomDrawerOpen(false);
		setError("Login expired. Please enter again.");
	}, []);

	const applyRoomState = useCallback((state: RoomState) => {
		setRoomState(state);
		setCurrentRoom({ id: state.roomId, ownerUserId: state.ownerUserId });
	}, []);

	const { status: socketStatus, lastError: socketError, sendCatMove } = useRoomSocket({
		token,
		roomId: currentRoom?.id ?? null,
		onRoomState: applyRoomState,
		onAuthError: handleTokenExpired,
	});

	const loadRooms = useCallback(
		async (authToken: string) => {
			setIsLoadingRooms(true);

			try {
				setRooms(await listRooms(authToken));
			} catch (roomsError) {
				if (roomsError instanceof ApiError && roomsError.status === 401) {
					handleTokenExpired();
				} else {
					setError(getErrorMessage(roomsError, "Failed to load rooms."));
				}
			} finally {
				setIsLoadingRooms(false);
			}
		},
		[handleTokenExpired],
	);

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
				setCurrentRoom(session.room);

				const state = await getRoom(session.room.id, storedToken);
				applyRoomState(state);
				await loadRooms(storedToken);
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
	}, [applyRoomState, handleTokenExpired, loadRooms]);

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
			setCurrentRoom(session.room);

			const state = await getRoom(session.room.id, session.token);
			applyRoomState(state);
			await loadRooms(session.token);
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
			setIsRoomDrawerOpen(false);
			await loadRooms(token);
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
		if (token) {
			void leaveRoom(token).catch(() => {});
		}

		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentRoom(null);
		setRoomState(null);
		setRooms([]);
		setIsRoomDrawerOpen(false);
		setError(null);
	};

	const handleOpenRooms = () => {
		setIsRoomDrawerOpen(true);
		if (token) {
			void loadRooms(token);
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

	const membersCount = roomState?.members.length ?? 0;

	if (isBooting || isDebugLoading) {
		return (
			<div className={checkerboardStyles.screen}>
				<span className={styles.loadingText}>loading meowlab...</span>
			</div>
		);
	}

	if (!token || !currentUser || !currentRoom) {
		return <LoginPanel error={error} isLoading={isLoggingIn} onLogin={handleLogin} />;
	}

	return (
		<main className="relative h-dvh min-h-[520px] overflow-hidden bg-[#b8e986]">
			<motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="absolute inset-0">
				<RoomCanvas roomState={roomState} currentUserId={currentUser.id} onMoveCat={handleMoveCat} />
			</motion.section>

			<div className="absolute right-3 top-3 z-20 flex items-center gap-2 sm:right-5 sm:top-5">
				<button
					type="button"
					onClick={handleOpenRooms}
					className={styles.roomButton}
					aria-label="open rooms"
					title="rooms"
				>
					<span className={styles.roomButtonIcon} aria-hidden="true" />
				</button>
			</div>

			<RoomToolbar
				currentUsername={currentUser.username}
				roomId={currentRoom.id}
				memberCount={membersCount}
				socketStatus={socketStatus}
				error={socketError ?? error}
				isOpen={isRoomDrawerOpen}
				isJoining={isJoining}
				isLoadingRooms={isLoadingRooms}
				rooms={rooms}
				onClose={() => setIsRoomDrawerOpen(false)}
				onJoinRoom={handleJoinRoom}
				onLogout={handleLogout}
				onRefreshRooms={() => (token ? loadRooms(token) : Promise.resolve())}
			/>
		</main>
	);
};
