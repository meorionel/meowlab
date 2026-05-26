"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { env } from "@/config/env";
import type { PomodoroTimerState, RoomSocketStatus, RoomState, ServerRoomMessage } from "@/shared/api/types";

type UseRoomSocketOptions = {
	token: string | null;
	roomId: string | null;
	onRoomState: (state: RoomState) => void;
	onCatJump?: (userId: string) => void;
	onPomodoroTimer?: (state: PomodoroTimerState) => void;
	onPomodoroComplete?: (userId: string) => void;
	onPomodoroStop?: (userId: string) => void;
	onAuthError?: () => void;
	onSessionReplaced?: (message?: string) => void;
};

const SESSION_REPLACED_CLOSE_CODE = 4001;
const SESSION_REPLACED_CLOSE_REASON = "SESSION_REPLACED";

export const useRoomSocket = ({ token, roomId, onRoomState, onCatJump, onPomodoroTimer, onPomodoroComplete, onPomodoroStop, onAuthError, onSessionReplaced }: UseRoomSocketOptions) => {
	const socketRef = useRef<WebSocket | null>(null);
	const reconnectTimerRef = useRef<number | null>(null);
	const heartbeatTimerRef = useRef<number | null>(null);
	const didReconnectRef = useRef(false);
	const didHandleSessionReplacedRef = useRef(false);
	const pendingMoveRef = useRef<{ x: number; y: number } | null>(null);
	const isRoomSocketReadyRef = useRef(false);
	const onRoomStateRef = useRef(onRoomState);
	const onCatJumpRef = useRef(onCatJump);
	const onPomodoroTimerRef = useRef(onPomodoroTimer);
	const onPomodoroCompleteRef = useRef(onPomodoroComplete);
	const onPomodoroStopRef = useRef(onPomodoroStop);
	const onAuthErrorRef = useRef(onAuthError);
	const onSessionReplacedRef = useRef(onSessionReplaced);
	const [status, setStatus] = useState<RoomSocketStatus>("disconnected");
	const [lastError, setLastError] = useState<string | null>(null);

	useEffect(() => {
		onRoomStateRef.current = onRoomState;
	}, [onRoomState]);

	useEffect(() => {
		onCatJumpRef.current = onCatJump;
	}, [onCatJump]);

	useEffect(() => {
		onPomodoroTimerRef.current = onPomodoroTimer;
	}, [onPomodoroTimer]);

	useEffect(() => {
		onPomodoroCompleteRef.current = onPomodoroComplete;
	}, [onPomodoroComplete]);

	useEffect(() => {
		onPomodoroStopRef.current = onPomodoroStop;
	}, [onPomodoroStop]);

	useEffect(() => {
		onAuthErrorRef.current = onAuthError;
	}, [onAuthError]);

	useEffect(() => {
		onSessionReplacedRef.current = onSessionReplaced;
	}, [onSessionReplaced]);

	useEffect(() => {
		if (!token || !roomId) {
			pendingMoveRef.current = null;
			return;
		}

		let closedByEffect = false;

		const clearReconnectTimer = () => {
			if (reconnectTimerRef.current !== null) {
				window.clearTimeout(reconnectTimerRef.current);
				reconnectTimerRef.current = null;
			}
		};

		const clearHeartbeatTimer = () => {
			if (heartbeatTimerRef.current !== null) {
				window.clearInterval(heartbeatTimerRef.current);
				heartbeatTimerRef.current = null;
			}
		};

		const sendPresencePing = (socket: WebSocket) => {
			if (socket.readyState !== WebSocket.OPEN) {
				return;
			}

			socket.send(JSON.stringify({ type: "presence_ping" }));
		};

		const handleSessionReplaced = (message?: string) => {
			if (didHandleSessionReplacedRef.current) {
				return;
			}

			didHandleSessionReplacedRef.current = true;
			clearReconnectTimer();
			clearHeartbeatTimer();
			onSessionReplacedRef.current?.(message);
		};

		const connect = () => {
			clearReconnectTimer();
			clearHeartbeatTimer();
			didHandleSessionReplacedRef.current = false;
			setStatus("connecting");
			setLastError(null);

			const url = new URL("/ws/room", env.wsBaseUrl);
			url.searchParams.set("token", token);
			url.searchParams.set("roomId", roomId);

			const socket = new WebSocket(url.toString());
			socketRef.current = socket;
			isRoomSocketReadyRef.current = false;

			socket.onopen = () => {
				didReconnectRef.current = false;
				sendPresencePing(socket);
				heartbeatTimerRef.current = window.setInterval(() => sendPresencePing(socket), 3000);
			};

			socket.onmessage = (event) => {
				try {
					const message = JSON.parse(String(event.data)) as ServerRoomMessage;

					if (message.type === "room_state") {
						isRoomSocketReadyRef.current = true;
						setStatus("connected");
						onRoomStateRef.current(message.payload);
						flushPendingMove(socket, pendingMoveRef, setLastError);
						return;
					}

					if (message.type === "cat_jump") {
						onCatJumpRef.current?.(message.payload.userId);
						return;
					}

					if (message.type === "pomodoro_timer") {
						onPomodoroTimerRef.current?.(message.payload);
						return;
					}

					if (message.type === "pomodoro_complete") {
						onPomodoroCompleteRef.current?.(message.payload.userId);
						return;
					}

					if (message.type === "pomodoro_stop") {
						onPomodoroStopRef.current?.(message.payload.userId);
						return;
					}

					if (message.type === "session_replaced") {
						handleSessionReplaced(message.payload?.message);
						return;
					}

					if (message.type === "error") {
						const errorMessage = message.payload?.message ?? "WebSocket error";
						setLastError(errorMessage);

						const normalizedError = errorMessage.toLowerCase();
						if (normalizedError.includes("token") || normalizedError.includes("unauthorized")) {
							onAuthErrorRef.current?.();
						}
					}
				} catch {
					setLastError("Invalid WebSocket message");
				}
			};

			socket.onerror = () => {
				setLastError("WebSocket connection error");
			};

			socket.onclose = (event) => {
				clearHeartbeatTimer();
				if (socketRef.current === socket) {
					socketRef.current = null;
				}
				isRoomSocketReadyRef.current = false;
				setStatus("disconnected");

				if (event.code === SESSION_REPLACED_CLOSE_CODE || event.reason === SESSION_REPLACED_CLOSE_REASON) {
					handleSessionReplaced();
					return;
				}

				if (!closedByEffect && !didReconnectRef.current && !didHandleSessionReplacedRef.current) {
					didReconnectRef.current = true;
					reconnectTimerRef.current = window.setTimeout(connect, 1200);
				}
			};
		};

		connect();

		const leaveOnPageExit = () => {
			socketRef.current?.close();
			socketRef.current = null;

			void fetch(`${env.apiBaseUrl}/rooms/leave`, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${token}`,
				},
				keepalive: true,
			}).catch(() => {});
		};

		window.addEventListener("pagehide", leaveOnPageExit);
		window.addEventListener("beforeunload", leaveOnPageExit);

		return () => {
			closedByEffect = true;
			window.removeEventListener("pagehide", leaveOnPageExit);
			window.removeEventListener("beforeunload", leaveOnPageExit);
			clearReconnectTimer();
			clearHeartbeatTimer();
			didReconnectRef.current = false;
			didHandleSessionReplacedRef.current = false;
			socketRef.current?.close();
			socketRef.current = null;
			isRoomSocketReadyRef.current = false;
		};
	}, [roomId, token]);

	const sendCatMove = useCallback((x: number, y: number) => {
		const socket = socketRef.current;
		const nextMove = {
			x: Math.round(x),
			y: Math.round(y),
		};

		pendingMoveRef.current = nextMove;

		if (!socket || socket.readyState !== WebSocket.OPEN || !isRoomSocketReadyRef.current) {
			return false;
		}

		try {
			sendMove(socket, nextMove);
			pendingMoveRef.current = null;
		} catch {
			setLastError("WebSocket send failed");
			socket.close();
			return false;
		}

		return true;
	}, []);

	const sendCatJump = useCallback(() => {
		const socket = socketRef.current;
		if (!socket || socket.readyState !== WebSocket.OPEN || !isRoomSocketReadyRef.current) {
			return false;
		}

		try {
			socket.send(JSON.stringify({ type: "cat_jump" }));
		} catch {
			setLastError("WebSocket send failed");
			socket.close();
			return false;
		}

		return true;
	}, []);

	const sendPomodoroStart = useCallback((durationMinutes: number) => {
		const socket = socketRef.current;
		if (!socket || socket.readyState !== WebSocket.OPEN || !isRoomSocketReadyRef.current) {
			return false;
		}

		try {
			socket.send(JSON.stringify({ type: "pomodoro_start", payload: { durationMinutes } }));
		} catch {
			setLastError("WebSocket send failed");
			socket.close();
			return false;
		}

		return true;
	}, []);

	const sendPomodoroStop = useCallback(() => {
		const socket = socketRef.current;
		if (!socket || socket.readyState !== WebSocket.OPEN || !isRoomSocketReadyRef.current) {
			return false;
		}

		try {
			socket.send(JSON.stringify({ type: "pomodoro_stop" }));
		} catch {
			setLastError("WebSocket send failed");
			socket.close();
			return false;
		}

		return true;
	}, []);

	return {
		status,
		lastError,
		sendCatMove,
		sendCatJump,
		sendPomodoroStart,
		sendPomodoroStop,
	};
};

function sendMove(socket: WebSocket, position: { x: number; y: number }) {
	socket.send(
		JSON.stringify({
			type: "cat_move",
			payload: position,
		}),
	);
}

function flushPendingMove(
	socket: WebSocket,
	pendingMoveRef: MutableRefObject<{ x: number; y: number } | null>,
	setLastError: Dispatch<SetStateAction<string | null>>,
) {
	const pendingMove = pendingMoveRef.current;
	if (!pendingMove || socket.readyState !== WebSocket.OPEN) {
		return;
	}

	try {
		sendMove(socket, pendingMove);
		pendingMoveRef.current = null;
	} catch {
		setLastError("WebSocket send failed");
		socket.close();
	}
}
