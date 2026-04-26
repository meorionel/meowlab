"use client";

import { format } from "date-fns";
import { FormEvent, useState } from "react";
import { cn } from "../../shared/utils/cn";
import type { RoomSocketStatus } from "./types";

type RoomToolbarProps = {
	currentUsername: string;
	roomId: string;
	memberCount: number;
	socketStatus: RoomSocketStatus;
	lastSyncedAt?: Date | null;
	error?: string | null;
	isJoining?: boolean;
	onJoinRoom: (roomId: string) => Promise<void>;
	onLogout: () => void;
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
	lastSyncedAt,
	error,
	isJoining = false,
	onJoinRoom,
	onLogout,
}: RoomToolbarProps) => {
	const [targetRoomId, setTargetRoomId] = useState("");

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		await onJoinRoom(targetRoomId);
	};

	return (
		<aside className="game-panel pointer-events-auto w-full rounded-lg p-4 sm:w-[360px]">
			<div className="mb-4 flex items-center justify-between gap-3">
				<div>
					<p className="text-xl text-[#4f7a33]">player</p>
					<p className="truncate text-3xl text-[#21351d]">{currentUsername}</p>
				</div>
				<button type="button" onClick={onLogout} className="game-button rounded px-3 py-2 text-xl">
					logout
				</button>
			</div>

			<div className="space-y-2 rounded border-3 border-[#23411f] bg-[#e9ffd4] p-3 text-2xl">
				<div className="flex justify-between gap-3">
					<span>room</span>
					<span className="max-w-[210px] truncate text-right text-[#2f5f2d]">{roomId}</span>
				</div>
				<div className="flex justify-between">
					<span>cats</span>
					<span>{memberCount}/20</span>
				</div>
				<div className="flex items-center justify-between">
					<span>socket</span>
					<span className="flex items-center gap-2">
						<span className={cn("h-3 w-3 rounded-full border-2 border-[#23411f]", statusStyles[socketStatus])} />
						{socketStatus}
					</span>
				</div>
				<div className="flex justify-between">
					<span>sync</span>
					<span>{lastSyncedAt ? format(lastSyncedAt, "HH:mm:ss") : "--:--:--"}</span>
				</div>
			</div>

			<form onSubmit={handleSubmit} className="mt-4 space-y-3">
				<label className="block">
					<span className="mb-1 block text-xl text-[#4f7a33]">join roomId</span>
					<input
						value={targetRoomId}
						onChange={(event) => setTargetRoomId(event.target.value)}
						placeholder="paste room id"
						className="w-full rounded border-3 border-[#23411f] bg-[#fffdf1] px-3 py-2 text-2xl text-[#21351d] outline-none focus:bg-white focus:ring-4 focus:ring-[#ffd166]"
					/>
				</label>

				<button disabled={isJoining} type="submit" className="game-button w-full rounded px-4 py-2 text-2xl">
					{isJoining ? "joining..." : "join"}
				</button>
			</form>

			{error ? <p className="mt-4 rounded border-2 border-[#9d2f28] bg-[#ffe7df] px-3 py-2 text-xl text-[#9d2f28]">{error}</p> : null}
		</aside>
	);
};
