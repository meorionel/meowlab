"use client";

import { useEffect, useState } from "react";

const ROOM_STATUS_DEBUG_EVENT = "meowlab:roomStatusChange";
const ROOM_STATUS_DEBUG_STORAGE_KEY = "meowlab:roomStatus";

export const ROOM_DEBUG_STATUSES = [
	"live",
	"loading",
	"room-loading",
	"login",
	"empty-room",
	"canvas-error",
	"socket-error",
	"friends-loading",
	"joining",
	"leaving",
] as const;

export type RoomDebugStatus = (typeof ROOM_DEBUG_STATUSES)[number];

type MeowLabDebugConsole = {
	statuses: readonly RoomDebugStatus[];
	getRoomStatus: () => RoomDebugStatus;
	setRoomStatus: (status: string) => RoomDebugStatus;
	clearRoomStatus: () => RoomDebugStatus;
	roomStatus: RoomDebugStatus;
};

declare global {
	interface Window {
		meowlabDebug?: MeowLabDebugConsole;
		__MEOWLAB_ROOM_STATUS__?: RoomDebugStatus;
	}
}

const clearValues = new Set(["", "live", "default", "off", "clear", "reset"]);

const canUseRoomDebug = () => {
	if (typeof window === "undefined") {
		return false;
	}

	return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_MEOWLAB_ROOM_STATUS_DEBUG !== "false";
};

const normalizeRoomDebugStatus = (value: string | null): RoomDebugStatus | null => {
	const normalized = value?.trim().toLowerCase() ?? "";
	if (clearValues.has(normalized)) {
		return "live";
	}

	return ROOM_DEBUG_STATUSES.includes(normalized as RoomDebugStatus) ? (normalized as RoomDebugStatus) : null;
};

const getQueryRoomStatus = () => {
	try {
		return new URLSearchParams(window.location.search).get("roomStatus");
	} catch {
		return null;
	}
};

const getStoredRoomStatus = () => {
	try {
		return window.localStorage.getItem(ROOM_STATUS_DEBUG_STORAGE_KEY);
	} catch {
		return null;
	}
};

const persistRoomStatus = (status: RoomDebugStatus) => {
	try {
		if (status === "live") {
			window.localStorage.removeItem(ROOM_STATUS_DEBUG_STORAGE_KEY);
		} else {
			window.localStorage.setItem(ROOM_STATUS_DEBUG_STORAGE_KEY, status);
		}
	} catch {}
};

const replaceRoomStatusQueryIfPresent = (status: RoomDebugStatus) => {
	try {
		const url = new URL(window.location.href);
		if (!url.searchParams.has("roomStatus")) {
			return;
		}

		if (status === "live") {
			url.searchParams.delete("roomStatus");
		} else {
			url.searchParams.set("roomStatus", status);
		}

		window.history.replaceState(window.history.state, "", url);
	} catch {}
};

const emitRoomStatusChange = () => {
	window.dispatchEvent(new CustomEvent(ROOM_STATUS_DEBUG_EVENT));
};

const readRoomDebugStatus = (): RoomDebugStatus => {
	if (!canUseRoomDebug()) {
		return "live";
	}

	const queryStatus = normalizeRoomDebugStatus(getQueryRoomStatus());
	if (queryStatus) {
		persistRoomStatus(queryStatus);
		return queryStatus;
	}

	return normalizeRoomDebugStatus(getStoredRoomStatus()) ?? "live";
};

export const setRoomDebugStatus = (value: string): RoomDebugStatus => {
	if (!canUseRoomDebug()) {
		return "live";
	}

	const status = normalizeRoomDebugStatus(value);
	if (!status) {
		console.warn(`[MeowLab debug] Unknown roomStatus "${value}". Valid values: ${ROOM_DEBUG_STATUSES.join(", ")}`);
		return readRoomDebugStatus();
	}

	persistRoomStatus(status);
	replaceRoomStatusQueryIfPresent(status);
	window.__MEOWLAB_ROOM_STATUS__ = status;
	emitRoomStatusChange();
	return status;
};

const installRoomDebugConsole = () => {
	if (!canUseRoomDebug()) {
		return;
	}

	const debugConsole: MeowLabDebugConsole = {
		statuses: ROOM_DEBUG_STATUSES,
		getRoomStatus: readRoomDebugStatus,
		setRoomStatus: setRoomDebugStatus,
		clearRoomStatus: () => setRoomDebugStatus("live"),
		roomStatus: readRoomDebugStatus(),
	};

	Object.defineProperty(debugConsole, "roomStatus", {
		configurable: true,
		get: readRoomDebugStatus,
		set: (status: string) => {
			setRoomDebugStatus(status);
		},
	});

	window.meowlabDebug = debugConsole;
	window.__MEOWLAB_ROOM_STATUS__ = readRoomDebugStatus();
};

export const useRoomDebugStatus = () => {
	const [roomDebugStatus, setRoomDebugStatusState] = useState<RoomDebugStatus>(readRoomDebugStatus);

	useEffect(() => {
		if (!canUseRoomDebug()) {
			return;
		}

		const updateRoomStatus = () => {
			const nextStatus = readRoomDebugStatus();
			window.__MEOWLAB_ROOM_STATUS__ = nextStatus;
			setRoomDebugStatusState(nextStatus);
		};

		installRoomDebugConsole();
		updateRoomStatus();

		window.addEventListener("storage", updateRoomStatus);
		window.addEventListener("popstate", updateRoomStatus);
		window.addEventListener(ROOM_STATUS_DEBUG_EVENT, updateRoomStatus);

		return () => {
			window.removeEventListener("storage", updateRoomStatus);
			window.removeEventListener("popstate", updateRoomStatus);
			window.removeEventListener(ROOM_STATUS_DEBUG_EVENT, updateRoomStatus);
		};
	}, []);

	return roomDebugStatus;
};
