"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";
import type { RoomListItem, RoomSocketStatus } from "@/shared/api/types";
import { PixelCardMenu } from "@/shared/components/pixel";
import { cn } from "@/shared/utils/cn";

import styles from "./RoomToolbar.module.css";

type RoomToolbarProps = {
	currentUsername: string;
	roomId: string;
	memberCount: number;
	socketStatus: RoomSocketStatus;
	error?: string | null;
	isOpen: boolean;
	isJoining?: boolean;
	isLoadingRooms?: boolean;
	rooms: RoomListItem[];
	onClose: () => void;
	onJoinRoom: (roomId: string) => Promise<void>;
	onLogout: () => void;
	onRefreshRooms: () => Promise<void>;
};

const statusStyles: Record<RoomSocketStatus, string> = {
	connected: "bg-[#7acb55]",
	connecting: "bg-[#ffd166]",
	disconnected: "bg-[#e76f51]",
};

export const RoomToolbar = ({
	currentUsername,
	roomId,
	memberCount,
	socketStatus,
	error,
	isOpen,
	isJoining = false,
	isLoadingRooms = false,
	rooms,
	onClose,
	onJoinRoom,
	onLogout,
	onRefreshRooms,
}: RoomToolbarProps) => {
	const [targetRoomId, setTargetRoomId] = useState("");

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		await onJoinRoom(targetRoomId);
	};

	const handleJoin = async (nextRoomId: string) => {
		await onJoinRoom(nextRoomId);
	};

	return (
		<AnimatePresence>
			{isOpen ? (
				<>
					<motion.button
						aria-label="close rooms"
						type="button"
						className="fixed inset-0 z-30 cursor-default bg-[#173c4f]/25"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
					/>
					<motion.aside
						initial={{ opacity: 0, scale: 0.92, y: -10 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={{ opacity: 0, scale: 0.92, y: -10 }}
						transition={{ duration: 0.22, ease: "easeOut" }}
						className={styles.menuShell}
					>
						<PixelCardMenu
							className={styles.menuCard}
							contentClassName={styles.menuContent}
							closeButtonClassName={styles.closeButton}
							closeLabel="close rooms"
							onClose={onClose}
						>
							<div className="mb-4 flex items-start justify-between gap-3 pr-12">
								<div className="min-w-0">
									<p className="text-xl text-[#9b764f]">player</p>
									<p className="truncate text-3xl text-[#6f513b]">{currentUsername}</p>
								</div>
							</div>

							<div className="grid grid-cols-2 gap-2 text-xl">
								<div className={styles.statTile}>
									<p className="text-[#9b764f]">cats</p>
									<p className="text-2xl text-[#6f513b]">{memberCount}/20</p>
								</div>
								<div className={styles.statTile}>
									<p className="text-[#9b764f]">socket</p>
									<p className="flex items-center gap-2 text-2xl text-[#6f513b]">
										<span className={cn("h-3 w-3 rounded-full border-2 border-[#8d6748]", statusStyles[socketStatus])} />
										{socketStatus}
									</p>
								</div>
							</div>

							<div className="mt-4 flex items-center justify-between gap-2">
								<p className="text-3xl text-[#6f513b]">rooms</p>
								<button disabled={isLoadingRooms} type="button" onClick={onRefreshRooms} className={styles.textButton}>
									{isLoadingRooms ? "..." : "refresh"}
								</button>
							</div>

							<div className={styles.roomList}>
								{rooms.length > 0 ? (
									rooms.map((room) => {
										const isCurrentRoom = room.id === roomId;

										return (
											<button
												key={room.id}
												type="button"
												disabled={isJoining || isCurrentRoom}
												onClick={() => void handleJoin(room.id)}
												className={cn(styles.roomButton, isCurrentRoom && styles.currentRoomButton)}
											>
												<span className="flex items-center justify-between gap-3 text-2xl text-[#6f513b]">
													<span className="min-w-0 truncate">{room.ownerUsername}</span>
													<span>{room.memberCount}/20</span>
												</span>
												<span className="mt-1 flex items-center justify-between gap-3 text-lg text-[#9b764f]">
													<span className="min-w-0 truncate">{room.id}</span>
													<span>{isCurrentRoom ? "current" : room.isOwner ? "mine" : "join"}</span>
												</span>
											</button>
										);
									})
								) : (
									<div className={styles.emptyRooms}>no rooms</div>
								)}
							</div>

							<form onSubmit={handleSubmit} className={styles.joinForm}>
								<label className="block">
									<span className="mb-1 block text-xl text-[#9b764f]">room id</span>
									<input
										value={targetRoomId}
										onChange={(event) => setTargetRoomId(event.target.value)}
										placeholder="room id"
										className={styles.roomInput}
									/>
								</label>

								<div className="grid grid-cols-[1fr_auto] gap-2">
									<button disabled={isJoining} type="submit" className={styles.actionButton}>
										{isJoining ? "joining..." : "join"}
									</button>
									<button type="button" onClick={onLogout} className={styles.actionButton}>
										logout
									</button>
								</div>
							</form>

							{error ? <p className={styles.errorMessage}>{error}</p> : null}
						</PixelCardMenu>
					</motion.aside>
				</>
			) : null}
		</AnimatePresence>
	);
};
