"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
	RoomCanvasProps,
	CanvasPosition,
	CatAnimationState,
	RoomScene,
	PixiApplication,
	PixiModule,
	PixiPointerEvent,
	PixiEventTarget,
	PixiTicker,
} from "./RoomCanvas.types";
import { RoomCanvasDebugPanel, createRoomDebugSummary } from "./RoomCanvas.debug";
import { getRoomViewport, screenToWorld, isWalkableWorldPosition, worldToScreen, getInitialDebugVisibility, persistDebugVisibility, getPixiResolution } from "./roomMapUtils";
import { createRoomAssets, loadTexture, loadPixelFont, drawScene, safeDestroyApplication } from "./roomScene";
import { startCatJump, syncSceneMembers, animateSceneCats } from "./catAnimation";

export const RoomCanvas = ({ roomState, currentUserId, catJumpEvent, pomodoroTimerStates, pomodoroCompleteEvent, onMoveCat, onJumpCat, onReady, onError }: RoomCanvasProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<import("pixi.js").Application | null>(null);
	const pixiRef = useRef<PixiModule | null>(null);
	const assetsRef = useRef<ReturnType<typeof createRoomAssets> | null>(null);
	const sceneRef = useRef<RoomScene | null>(null);
	const roomMapRef = useRef<import("@/shared/api/types").RoomMap | null>(null);
	const membersRef = useRef<import("@/shared/api/types").RoomMember[]>([]);
	const onMoveCatRef = useRef(onMoveCat);
	const onJumpCatRef = useRef(onJumpCat);
	const onReadyRef = useRef(onReady);
	const onErrorRef = useRef(onError);
	const hasReportedReadyRef = useRef(false);
	const displayedPositionsRef = useRef(new Map<string, CanvasPosition>());
	const catAnimationStateRef = useRef(new Map<string, CatAnimationState>());
	const countdownContainerRef = useRef<HTMLDivElement | null>(null);
	const countdownElementsRef = useRef(new Map<string, HTMLDivElement>());
	const countdownScreenPositionsRef = useRef(new Map<string, { x: number; y: number }>());
	const [isReady, setIsReady] = useState(false);
	const [canvasError, setCanvasError] = useState<string | null>(null);
	const [isDebugVisible, setIsDebugVisible] = useState(getInitialDebugVisibility);
	const [size, setSize] = useState({ width: 1200, height: 720 });
	const isDebugVisibleRef = useRef(isDebugVisible);

	const members = useMemo(() => roomState?.members ?? [], [roomState?.members]);
	const roomId = roomState?.roomId ?? null;
	const roomMap = roomState?.map ?? null;
	const roomMapKey = useMemo(() => (roomMap ? JSON.stringify(roomMap) : ""), [roomMap]);
	const debugSummary = useMemo(() => createRoomDebugSummary(roomState, members), [members, roomState]);

	useEffect(() => {
		isDebugVisibleRef.current = isDebugVisible;
	}, [isDebugVisible]);

	useEffect(() => {
		roomMapRef.current = roomMap;
	}, [roomMap]);

	useEffect(() => {
		if (!isDebugVisible) {
			return;
		}

		console.info("[RoomCanvas] props/map summary", debugSummary);
		(window as typeof window & { __MEOWLAB_ROOM_DEBUG__?: unknown }).__MEOWLAB_ROOM_DEBUG__ = debugSummary;
	}, [debugSummary, isDebugVisible]);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "F2") {
				return;
			}

			event.preventDefault();
			setIsDebugVisible((current) => {
				const next = !current;
				isDebugVisibleRef.current = next;
				persistDebugVisibility(next);
				if (next) {
					console.info("[RoomCanvas] debug enabled");
				}
				return next;
			});
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, []);

	useEffect(() => {
		membersRef.current = members;
	}, [members]);

	useEffect(() => {
		onMoveCatRef.current = onMoveCat;
	}, [onMoveCat]);

	useEffect(() => {
		onJumpCatRef.current = onJumpCat;
	}, [onJumpCat]);

	useEffect(() => {
		onReadyRef.current = onReady;
	}, [onReady]);

	useEffect(() => {
		onErrorRef.current = onError;
	}, [onError]);

	useEffect(() => {
		hasReportedReadyRef.current = false;
	}, [roomId, roomMapKey]);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			setSize({
				width: Math.max(320, Math.floor(width)),
				height: Math.max(520, Math.floor(height)),
			});
		});
		observer.observe(container);

		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		let disposed = false;

		const setup = async () => {
			if (isDebugVisibleRef.current) {
				console.info("[RoomCanvas] pixi setup start", {
					hasContainer: Boolean(containerRef.current),
				});
			}

			let app: PixiApplication | null = null;

			try {
				const Pixi = await import("pixi.js");
				if (disposed || !containerRef.current) {
					if (isDebugVisibleRef.current) {
						console.info("[RoomCanvas] pixi setup aborted", {
							disposed,
							hasContainer: Boolean(containerRef.current),
						});
					}
					return;
				}

				pixiRef.current = Pixi;
				app = new Pixi.Application();
				const width = Math.max(320, Math.floor(containerRef.current.clientWidth));
				const height = Math.max(520, Math.floor(containerRef.current.clientHeight));
				await app.init({
					antialias: false,
					autoDensity: true,
					backgroundAlpha: 0,
					resolution: getPixiResolution(),
					width,
					height,
				});
				await loadPixelFont();

				const [grassSheet, waterSheet, objectSheet, catSheet] = await Promise.all([
					loadTexture(Pixi, "/game/scene/Grass.png"),
					loadTexture(Pixi, "/game/scene/Water.png"),
					loadTexture(Pixi, "/game/scene/Basic_Grass_Biom_things.png"),
					loadTexture(Pixi, "/game/cat/Basic Charakter Spritesheet.png"),
				]);

				if (disposed || !containerRef.current) {
					safeDestroyApplication(app);
					return;
				}

				assetsRef.current = createRoomAssets(Pixi, grassSheet, waterSheet, objectSheet, catSheet);
				app.stage.sortableChildren = true;
				app.canvas.className = "h-full w-full";
				containerRef.current.appendChild(app.canvas);
				appRef.current = app;
				if (isDebugVisibleRef.current) {
					console.info("[RoomCanvas] pixi setup ready", {
						width,
						height,
					});
				}
				setCanvasError(null);
				setIsReady(true);
			} catch (setupError) {
				const message = setupError instanceof Error ? setupError.message : "Failed to load room canvas.";
				if (app) {
					safeDestroyApplication(app);
				}
				console.error("[RoomCanvas] pixi setup failed", setupError);
				setCanvasError(message);
				onErrorRef.current?.(message);
			}
		};

		void setup();

		return () => {
			disposed = true;
			if (appRef.current) {
				safeDestroyApplication(appRef.current);
			}
			appRef.current = null;
			pixiRef.current = null;
			assetsRef.current = null;
		};
	}, []);

	useEffect(() => {
		const app = appRef.current;
		const Pixi = pixiRef.current;
		const assets = assetsRef.current;
		const sceneMap = roomMapRef.current;
		if (!app || !Pixi || !assets || !isReady) {
			if (isDebugVisibleRef.current) {
				console.info("[RoomCanvas] scene draw skipped", {
					hasApp: Boolean(app),
					hasPixi: Boolean(Pixi),
					hasAssets: Boolean(assets),
					isReady,
				});
			}
			return;
		}

		app.renderer.resize(size.width, size.height);
		app.stage.removeChildren().forEach((child) => {
			try {
				if (!child.destroyed) {
					child.destroy({ children: true });
				}
			} catch {}
		});
		sceneRef.current = null;
		displayedPositionsRef.current.clear();
		catAnimationStateRef.current.clear();

		if (!sceneMap || !roomMapKey || !roomId) {
			if (isDebugVisibleRef.current) {
				console.info("[RoomCanvas] scene draw skipped: no map", {
					hasSceneMap: Boolean(sceneMap),
					roomMapKeyLength: roomMapKey.length,
					roomId,
				});
			}
			return;
		}

		try {
			app.stage.eventMode = "static";
			app.stage.hitArea = app.screen;

			const viewport = getRoomViewport(size.width, size.height, sceneMap);
			if (isDebugVisibleRef.current) {
				console.info("[RoomCanvas] drawing scene", {
					size: {
						width: size.width,
						height: size.height,
					},
					viewport,
					objects: sceneMap.objects?.length ?? 0,
					catalog: Object.keys(sceneMap.objectCatalog ?? {}).length,
					members: membersRef.current.length,
				});
			}
			const { layers, conditionalObjectGroups } = drawScene(Pixi, app, assets, size.width, size.height, sceneMap, viewport);
			const scene: RoomScene = {
				roomMap: sceneMap,
				viewport,
				layers,
				conditionalObjectGroups,
				animatedCats: new Map(),
				occlusionTileSignature: "",
			};
			sceneRef.current = scene;
			syncSceneMembers(Pixi, assets, scene, membersRef.current, currentUserId, () => onJumpCatRef.current(), displayedPositionsRef.current, catAnimationStateRef.current);
			if (!hasReportedReadyRef.current) {
				hasReportedReadyRef.current = true;
				onReadyRef.current?.(roomId);
			}

			const animateCats = () => {
				const currentScene = sceneRef.current;
				if (!currentScene) {
					return;
				}

				animateSceneCats(currentScene, assets, displayedPositionsRef.current, app.ticker.deltaMS || 16.67);
			};

			app.ticker.add(animateCats);

			const positionCountdownDOM = () => {
				const currentScene = sceneRef.current;
				if (!currentScene) return;
				const elementsRef = countdownElementsRef.current;
				const viewport = currentScene.viewport;
				currentScene.animatedCats.forEach((animatedCat, userId) => {
					const el = elementsRef.get(userId);
					if (!el) return;
					const displayedPos = displayedPositionsRef.current.get(userId);
					if (!displayedPos) return;
					const screenPos = worldToScreen(displayedPos, viewport);
					el.style.left = `${screenPos.x}px`;
					el.style.top = `${screenPos.y + (-76) * viewport.scale}px`;
				});
			};
			app.ticker.add(positionCountdownDOM);

			const handlePointerDown = (event: PixiPointerEvent) => {
				const currentScene = sceneRef.current;
				if (!currentScene) {
					return;
				}

				const elementsAtPoint = document.elementsFromPoint(event.global.x, event.global.y);
				const canvasElement = app.canvas;
				const isOverlayOnTop = elementsAtPoint.length > 0 && elementsAtPoint[0] !== canvasElement;
				if (isOverlayOnTop) {
					return;
				}

				const worldPosition = screenToWorld({ x: event.global.x, y: event.global.y }, currentScene.viewport);
				if (!isWalkableWorldPosition(worldPosition, currentScene.roomMap)) {
					return;
				}

				onMoveCatRef.current(Math.round(worldPosition.x), Math.round(worldPosition.y));
			};

			const stageEvents = app.stage as unknown as PixiEventTarget;
			stageEvents.addEventListener("pointerdown", handlePointerDown);

			return () => {
				(app.ticker as PixiTicker | null)?.remove(animateCats);
				(app.ticker as PixiTicker | null)?.remove(positionCountdownDOM);
				stageEvents.removeEventListener("pointerdown", handlePointerDown);
				if (sceneRef.current === scene) {
					sceneRef.current = null;
				}
			};
		} catch (drawError) {
			const message = drawError instanceof Error ? drawError.message : "Failed to draw room canvas.";
			console.error("[RoomCanvas] scene draw failed", drawError);
			onErrorRef.current?.(message);
		}
	}, [currentUserId, isReady, roomId, roomMapKey, size.height, size.width]);

	useEffect(() => {
		const Pixi = pixiRef.current;
		const assets = assetsRef.current;
		const scene = sceneRef.current;
		if (!Pixi || !assets || !scene || !isReady) {
			return;
		}

		syncSceneMembers(Pixi, assets, scene, members, currentUserId, () => onJumpCatRef.current(), displayedPositionsRef.current, catAnimationStateRef.current);
	}, [currentUserId, isReady, members]);

	useEffect(() => {
		if (!catJumpEvent) {
			return;
		}

		const animatedCat = sceneRef.current?.animatedCats.get(catJumpEvent.userId);
		if (!animatedCat) {
			return;
		}

		startCatJump(animatedCat);
	}, [catJumpEvent]);

	useEffect(() => {
		if (!pomodoroCompleteEvent) {
			return;
		}

		const animatedCat = sceneRef.current?.animatedCats.get(pomodoroCompleteEvent.userId);
		if (!animatedCat) {
			return;
		}

		animatedCat.pomodoroDoubleJump = true;
		startCatJump(animatedCat);
	}, [pomodoroCompleteEvent]);

	useEffect(() => {
		const container = countdownContainerRef.current;
		if (!container || !isReady) {
			return;
		}

		const elementsRef = countdownElementsRef.current;
		const activeUserIds = new Set(pomodoroTimerStates.keys());

		// Remove DOM elements for users without timers
		for (const [userId, el] of elementsRef) {
			if (!activeUserIds.has(userId)) {
				el.remove();
				elementsRef.delete(userId);
			}
		}

		// Create or update DOM elements for users with timers
		for (const [userId, state] of pomodoroTimerStates) {
			const minutes = Math.floor(state.remainingSeconds / 60);
			const secs = state.remainingSeconds % 60;
			const text = `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

			let el = elementsRef.get(userId);
			if (!el) {
				el = document.createElement("div");
				el.className = "absolute pointer-events-none text-center";
				el.style.cssText =
					"font-family:'BoutiqueBitmap9x9 1.6 R';font-weight:700;font-size:12px;" +
					"color:#ffffff;text-shadow:-1.5px -1.5px 0 #6f513b,1.5px -1.5px 0 #6f513b," +
					"-1.5px 1.5px 0 #6f513b,1.5px 1.5px 0 #6f513b;" +
					"transform:translate(-50%,-50%);z-index:1;line-height:1;white-space:nowrap";
				container.appendChild(el);
				elementsRef.set(userId, el);
			}
			if (el.textContent !== text) {
				el.textContent = text;
			}
		}
	}, [isReady, pomodoroTimerStates]);

	return (
		<div className="relative h-full min-h-[520px] overflow-hidden bg-[#8cc5cf]">
			<div ref={containerRef} className="absolute inset-0" />
			<RoomCanvasDebugPanel summary={debugSummary} isReady={isReady} isVisible={isDebugVisible} size={size} />
			{canvasError ? (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-2xl text-[#315227]">
					{canvasError}
				</div>
			) : null}
			{!canvasError && members.length === 0 ? (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-3xl text-[#315227]">
					loading...
				</div>
			) : null}
			<div ref={countdownContainerRef} className="pointer-events-none absolute inset-0" />
		</div>
	);
};
