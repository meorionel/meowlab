"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getMe } from "@/shared/api/auth";
import { ApiError } from "@/shared/api/http";
import { getRoom, joinRoom, leaveRoom, listRooms } from "@/shared/api/rooms";
import type { Room, RoomListItem, RoomState, User } from "@/shared/api/types";
import { PixelIconButton } from "@/shared/components/pixel";
import { authStorage } from "@/shared/storage/authStorage";

import { RoomCanvas } from "./RoomCanvas";
import styles from "./RoomPage.module.css";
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
	const [rooms, setRooms] = useState<RoomListItem[]>([]);
	const [isRoomDrawerOpen, setIsRoomDrawerOpen] = useState(false);
	const [isBooting, setIsBooting] = useState(true);
	const [isJoining, setIsJoining] = useState(false);
	const [isLoadingRooms, setIsLoadingRooms] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const clearSessionState = useCallback(() => {
		authStorage.clear();
		setToken(null);
		setCurrentUser(null);
		setCurrentRoom(null);
		setRoomState(null);
		setRooms([]);
		setIsRoomDrawerOpen(false);
	}, []);

	const handleTokenExpired = useCallback(() => {
		clearSessionState();
		setError("Login expired. Please enter again.");
		router.replace("/auth");
	}, [clearSessionState, router]);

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
				await loadRooms(storedToken);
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
	}, [applyRoomState, clearSessionState, handleTokenExpired, loadRooms, router]);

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

		clearSessionState();
		setError(null);
		router.replace("/auth");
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

	if (isBooting) {
		return (
			<div className="flex min-h-dvh items-center justify-center">
				<span className={styles.loadingText}>loading meowlab...</span>
			</div>
		);
	}

	if (!token || !currentUser || !currentRoom) {
		return (
			<main className="flex min-h-dvh items-center justify-center px-4">
				<section className="game-panel max-w-md rounded-lg p-6 text-center">
					<p className="text-3xl text-[#23411f]">{error ?? "Please log in to enter MeowLab."}</p>
					<button type="button" className="game-button mt-5 rounded-md px-5 py-2 text-2xl" onClick={() => router.replace("/auth")}>
						go to login
					</button>
				</section>
			</main>
		);
	}

	return (
		<main className="relative h-dvh min-h-[520px] overflow-hidden bg-[#b8e986]">
			<motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="absolute inset-0">
				<RoomCanvas roomState={roomState} currentUserId={currentUser.id} onMoveCat={handleMoveCat} />
			</motion.section>

			<div className="absolute right-3 top-3 z-20 flex items-center gap-2 sm:right-5 sm:top-5">
				<PixelIconButton
					type="button"
					onClick={handleOpenRooms}
					aria-label="open rooms"
					spriteName="house_button.png"
					spritePath="/game/ui/button"
					title="rooms"
				/>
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
