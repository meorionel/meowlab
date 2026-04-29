"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";
import type { RoomListItem, RoomSocketStatus } from "@/shared/api/types";
import { cn } from "@/shared/utils/cn";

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
						initial={{ x: "100%" }}
						animate={{ x: 0 }}
						exit={{ x: "100%" }}
						transition={{ duration: 0.22, ease: "easeOut" }}
						className="game-panel fixed bottom-3 right-3 top-3 z-40 flex w-[min(360px,calc(100vw-1.5rem))] flex-col rounded-lg p-4"
					>
						<div className="mb-4 flex items-start justify-between gap-3">
							<div className="min-w-0">
								<p className="text-xl text-[#4f7a33]">player</p>
								<p className="truncate text-3xl text-[#21351d]">{currentUsername}</p>
							</div>
							<button type="button" onClick={onClose} className="game-button grid h-10 w-10 place-items-center rounded text-2xl" aria-label="close">
								x
							</button>
						</div>

						<div className="grid grid-cols-2 gap-2 text-xl">
							<div className="rounded border-3 border-[#23411f] bg-[#e9ffd4] px-3 py-2">
								<p className="text-[#4f7a33]">cats</p>
								<p className="text-2xl text-[#21351d]">{memberCount}/20</p>
							</div>
							<div className="rounded border-3 border-[#23411f] bg-[#e9ffd4] px-3 py-2">
								<p className="text-[#4f7a33]">socket</p>
								<p className="flex items-center gap-2 text-2xl text-[#21351d]">
									<span className={cn("h-3 w-3 rounded-full border-2 border-[#23411f]", statusStyles[socketStatus])} />
									{socketStatus}
								</p>
							</div>
						</div>

						<div className="mt-4 flex items-center justify-between gap-2">
							<p className="text-3xl text-[#23411f]">rooms</p>
							<button disabled={isLoadingRooms} type="button" onClick={onRefreshRooms} className="game-button rounded px-3 py-1 text-xl">
								{isLoadingRooms ? "..." : "refresh"}
							</button>
						</div>

						<div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
							{rooms.length > 0 ? (
								rooms.map((room) => {
									const isCurrentRoom = room.id === roomId;

									return (
										<button
											key={room.id}
											type="button"
											disabled={isJoining || isCurrentRoom}
											onClick={() => void handleJoin(room.id)}
											className={cn(
												"w-full rounded border-3 border-[#23411f] bg-[#fffdf1] px-3 py-2 text-left shadow-[0_3px_0_#23411f] transition hover:bg-white",
												isCurrentRoom && "bg-[#dff7bf]",
											)}
										>
											<span className="flex items-center justify-between gap-3 text-2xl text-[#21351d]">
												<span className="min-w-0 truncate">{room.ownerUsername}</span>
												<span>{room.memberCount}/20</span>
											</span>
											<span className="mt-1 flex items-center justify-between gap-3 text-lg text-[#4f7a33]">
												<span className="min-w-0 truncate">{room.id}</span>
												<span>{isCurrentRoom ? "current" : room.isOwner ? "mine" : "join"}</span>
											</span>
										</button>
									);
								})
							) : (
								<div className="rounded border-3 border-[#23411f] bg-[#fffdf1] px-3 py-5 text-center text-2xl text-[#4f7a33]">
									no rooms
								</div>
							)}
						</div>

						<form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t-3 border-[#23411f] pt-4">
							<label className="block">
								<span className="mb-1 block text-xl text-[#4f7a33]">room id</span>
								<input
									value={targetRoomId}
									onChange={(event) => setTargetRoomId(event.target.value)}
									placeholder="room id"
									className="w-full rounded border-3 border-[#23411f] bg-[#fffdf1] px-3 py-2 text-2xl text-[#21351d] outline-none focus:bg-white focus:ring-4 focus:ring-[#ffd166]"
								/>
							</label>

							<div className="grid grid-cols-[1fr_auto] gap-2">
								<button disabled={isJoining} type="submit" className="game-button rounded px-4 py-2 text-2xl">
									{isJoining ? "joining..." : "join"}
								</button>
								<button type="button" onClick={onLogout} className="game-button rounded px-3 py-2 text-xl">
									logout
								</button>
							</div>
						</form>

						{error ? <p className="mt-3 rounded border-2 border-[#9d2f28] bg-[#ffe7df] px-3 py-2 text-xl text-[#9d2f28]">{error}</p> : null}
					</motion.aside>
				</>
			) : null}
		</AnimatePresence>
	);
};
