"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RoomMember, RoomState } from "@/shared/api/types";

type PixiModule = typeof import("pixi.js");
type PixiContainer = import("pixi.js").Container;
type PixiSprite = import("pixi.js").Sprite;
type PixiTexture = import("pixi.js").Texture;
type PixiPointerEvent = import("pixi.js").FederatedPointerEvent;
type PixiEventTarget = {
	addEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
	removeEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
};
type PixiTicker = {
	remove: (fn: () => void) => void;
};

type CanvasPosition = {
	x: number;
	y: number;
};

type CatDirection = "south" | "north" | "west" | "east";
type CatAction = "idle" | "walk";
type CatAnimationState = {
	direction: CatDirection;
	action: CatAction;
	frameIndex: number;
	frameTimer: number;
};

type RoomAssets = {
	grassBase: PixiTexture;
	grassSpecials: PixiTexture[];
	catFrames: Record<CatDirection, Record<CatAction, [PixiTexture, PixiTexture]>>;
};

type RoomCanvasProps = {
	roomState: RoomState | null;
	currentUserId: string;
	onMoveCat: (x: number, y: number) => void;
};

const CAT_MOVE_SPEED = 170;
const GRASS_TILE_SIZE = 16;
const GRASS_SCALE = 3;
const GRASS_DISPLAY_TILE_SIZE = GRASS_TILE_SIZE * GRASS_SCALE;
const GRASS_SPECIAL_TILE_IDS = ["50", "51", "52", "60", "61", "62"] as const;
const CAT_TILE_SIZE = 48;
const CAT_SCALE = 2.35;
const CAT_ANCHOR_Y = 0.68;
const CAT_SHADOW_Y = -4;
const CAT_LABEL_Y = -56;
const CAT_PADDING_X = 48;
const CAT_PADDING_TOP = 72;
const CAT_PADDING_BOTTOM = 34;
const PIXEL_FONT_FAMILY = "BoutiqueBitmap9x9 1.6 R";
const IDLE_FRAME_MS = 420;
const WALK_FRAME_MS = 180;
const CAT_CURSOR = 'url("/game/ui/cursor/Catpaw.png") 0 0, pointer';
const CAT_DIRECTION_ROWS: Record<CatDirection, number> = {
	south: 0,
	north: 1,
	west: 2,
	east: 3,
};

const hashString = (value: string) =>
	value.split("").reduce((total, char) => {
		return (total * 31 + char.charCodeAt(0)) >>> 0;
	}, 7);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const getTileFrame = (id: string, tileSize: number) => {
	const row = Number(id[0]);
	const column = Number.parseInt(id.slice(1), 16);
	return {
		x: column * tileSize,
		y: row * tileSize,
	};
};

const createTextureFrame = (Pixi: PixiModule, sourceTexture: PixiTexture, x: number, y: number, width: number, height: number) =>
	new Pixi.Texture({
		source: sourceTexture.source,
		frame: new Pixi.Rectangle(x, y, width, height),
	});

const createTileTexture = (Pixi: PixiModule, sourceTexture: PixiTexture, id: string, tileSize: number) => {
	const frame = getTileFrame(id, tileSize);
	return createTextureFrame(Pixi, sourceTexture, frame.x, frame.y, tileSize, tileSize);
};

const createCatFrames = (Pixi: PixiModule, sourceTexture: PixiTexture) => {
	const makeFrame = (direction: CatDirection, column: number) =>
		createTextureFrame(Pixi, sourceTexture, column * CAT_TILE_SIZE, CAT_DIRECTION_ROWS[direction] * CAT_TILE_SIZE, CAT_TILE_SIZE, CAT_TILE_SIZE);
	const pair = (first: PixiTexture, second: PixiTexture): [PixiTexture, PixiTexture] => [first, second];

	return {
		south: {
			idle: pair(makeFrame("south", 0), makeFrame("south", 1)),
			walk: pair(makeFrame("south", 2), makeFrame("south", 3)),
		},
		north: {
			idle: pair(makeFrame("north", 0), makeFrame("north", 1)),
			walk: pair(makeFrame("north", 2), makeFrame("north", 3)),
		},
		west: {
			idle: pair(makeFrame("west", 0), makeFrame("west", 1)),
			walk: pair(makeFrame("west", 2), makeFrame("west", 3)),
		},
		east: {
			idle: pair(makeFrame("east", 0), makeFrame("east", 1)),
			walk: pair(makeFrame("east", 2), makeFrame("east", 3)),
		},
	} satisfies RoomAssets["catFrames"];
};

const createRoomAssets = (Pixi: PixiModule, grassSheet: PixiTexture, catSheet: PixiTexture): RoomAssets => ({
	grassBase: createTileTexture(Pixi, grassSheet, "11", GRASS_TILE_SIZE),
	grassSpecials: GRASS_SPECIAL_TILE_IDS.map((id) => createTileTexture(Pixi, grassSheet, id, GRASS_TILE_SIZE)),
	catFrames: createCatFrames(Pixi, catSheet),
});

const getDirectionFromDelta = (dx: number, dy: number, fallback: CatDirection) => {
	if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
		return fallback;
	}

	if (Math.abs(dx) > Math.abs(dy)) {
		return dx > 0 ? "east" : "west";
	}

	return dy > 0 ? "south" : "north";
};

const createSeededRandom = (seed: number) => {
	let state = seed >>> 0;

	return () => {
		state += 0x6d2b79f5;
		let next = state;
		next = Math.imul(next ^ (next >>> 15), next | 1);
		next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
		return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
	};
};

const getGrassClusterOffsets = (random: () => number) => {
	const countRoll = random();
	const count = countRoll < 0.55 ? 1 : countRoll < 0.88 ? 2 : 3;
	const patterns = [
		[
			[0, 0],
			[1, 0],
			[0, 1],
		],
		[
			[0, 0],
			[-1, 0],
			[0, 1],
		],
		[
			[0, 0],
			[1, 0],
			[1, 1],
		],
		[
			[0, 0],
			[0, -1],
			[1, 0],
		],
		[
			[0, 0],
			[-1, 0],
			[-1, -1],
		],
		[
			[0, 0],
			[0, 1],
			[-1, 1],
		],
	] as const;

	return patterns[Math.floor(random() * patterns.length)]!.slice(0, count);
};

const moveToward = (current: CanvasPosition, target: CanvasPosition, maxDistance: number) => {
	const dx = target.x - current.x;
	const dy = target.y - current.y;
	const distance = Math.hypot(dx, dy);

	if (distance <= maxDistance || distance < 0.6) {
		return target;
	}

	const ratio = maxDistance / distance;
	return {
		x: current.x + dx * ratio,
		y: current.y + dy * ratio,
	};
};

const getMemberPosition = (member: RoomMember, index: number, width: number, height: number) => {
	const minX = CAT_PADDING_X;
	const maxX = Math.max(minX, width - CAT_PADDING_X);
	const minY = CAT_PADDING_TOP;
	const maxY = Math.max(minY, height - CAT_PADDING_BOTTOM);

	if (typeof member.position?.x === "number" && typeof member.position?.y === "number") {
		return {
			x: clamp(member.position.x, minX, maxX),
			y: clamp(member.position.y, minY, maxY),
		};
	}

	const hash = hashString(member.userId);
	return {
		x: minX + ((hash + index * 97) % Math.max(80, maxX - minX)),
		y: minY + ((hash + index * 53) % Math.max(80, maxY - minY)),
	};
};

const loadTexture = async (Pixi: PixiModule, src: string) => {
	const texture = await Pixi.Assets.load<PixiTexture>(src);
	if (!texture) {
		throw new Error(`Failed to load texture: ${src}`);
	}

	texture.source.scaleMode = "nearest";
	return texture;
};

const loadPixelFont = async () => {
	if (!("fonts" in document)) {
		return;
	}

	await document.fonts.load(`14px "${PIXEL_FONT_FAMILY}"`);
	await document.fonts.ready;
};

const drawScene = (Pixi: PixiModule, app: import("pixi.js").Application, assets: RoomAssets, width: number, height: number) => {
	const grass = new Pixi.TilingSprite({
		texture: assets.grassBase,
		width,
		height,
	});
	grass.tileScale.set(GRASS_SCALE);
	app.stage.addChild(grass);

	const specials = new Pixi.Container();
	const columns = Math.ceil(width / GRASS_DISPLAY_TILE_SIZE);
	const rows = Math.ceil(height / GRASS_DISPLAY_TILE_SIZE);
	const clusterCount = Math.max(6, Math.floor(columns * rows * 0.035));
	const random = createSeededRandom(hashString(`grass-distribution-${columns}-${rows}`));
	const occupiedTiles = new Set<string>();
	const clusterCenters: CanvasPosition[] = [];
	const maxAttempts = clusterCount * 12;
	for (let attempt = 0; attempt < maxAttempts && clusterCenters.length < clusterCount; attempt += 1) {
		const column = Math.floor(random() * columns);
		const row = Math.floor(random() * rows);
		const isTooClose = clusterCenters.some((center) => Math.hypot(center.x - column, center.y - row) < 3);
		if (isTooClose) {
			continue;
		}

		clusterCenters.push({ x: column, y: row });
		for (const [offsetColumn, offsetRow] of getGrassClusterOffsets(random)) {
			const tileColumn = column + offsetColumn;
			const tileRow = row + offsetRow;
			const tileKey = `${tileColumn}:${tileRow}`;
			if (tileColumn < 0 || tileColumn >= columns || tileRow < 0 || tileRow >= rows || occupiedTiles.has(tileKey)) {
				continue;
			}

			occupiedTiles.add(tileKey);
			const textureIndex = Math.floor(random() * assets.grassSpecials.length);
			const sprite = new Pixi.Sprite(assets.grassSpecials[textureIndex]);
			sprite.position.set(tileColumn * GRASS_DISPLAY_TILE_SIZE, tileRow * GRASS_DISPLAY_TILE_SIZE);
			sprite.scale.set(GRASS_SCALE);
			specials.addChild(sprite);
		}
	}
	app.stage.addChild(specials);
};

const drawCat = (Pixi: PixiModule, member: RoomMember, texture: PixiTexture, isOwnCat: boolean) => {
	const cat = new Pixi.Container();

	const shadow = new Pixi.Graphics();
	shadow.ellipse(0, CAT_SHADOW_Y, isOwnCat ? 18 : 16, isOwnCat ? 6 : 5).fill({ color: 0x22401f, alpha: 0.16 });

	const sprite = new Pixi.Sprite(texture);
	sprite.anchor.set(0.5, CAT_ANCHOR_Y);
	sprite.scale.set(isOwnCat ? CAT_SCALE : CAT_SCALE * 0.94);

	const label = new Pixi.Text({
		text: member.cat.name || member.username,
		style: {
			fontFamily: PIXEL_FONT_FAMILY,
			fontSize: 14,
			fontWeight: "700",
			fill: 0x21351d,
			stroke: {
				color: 0xf7ffe8,
				width: 4,
			},
		},
	});
	label.anchor.set(0.5);
	label.y = CAT_LABEL_Y;

	cat.addChild(shadow, sprite, label);
	return { cat, sprite };
};

export const RoomCanvas = ({ roomState, currentUserId, onMoveCat }: RoomCanvasProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<import("pixi.js").Application | null>(null);
	const pixiRef = useRef<PixiModule | null>(null);
	const assetsRef = useRef<RoomAssets | null>(null);
	const displayedPositionsRef = useRef(new Map<string, CanvasPosition>());
	const catAnimationStateRef = useRef(new Map<string, CatAnimationState>());
	const [isReady, setIsReady] = useState(false);
	const [size, setSize] = useState({ width: 1200, height: 720 });

	const members = useMemo(() => roomState?.members ?? [], [roomState?.members]);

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
			const Pixi = await import("pixi.js");
			if (disposed || !containerRef.current) {
				return;
			}

			pixiRef.current = Pixi;
			const app = new Pixi.Application();
			const width = Math.max(320, Math.floor(containerRef.current.clientWidth));
			const height = Math.max(520, Math.floor(containerRef.current.clientHeight));
			await app.init({
				antialias: false,
				autoDensity: true,
				backgroundAlpha: 0,
				resolution: window.devicePixelRatio || 1,
				width,
				height,
			});
			await loadPixelFont();

			const [grassSheet, catSheet] = await Promise.all([
				loadTexture(Pixi, "/game/scene/Grass.png"),
				loadTexture(Pixi, "/game/cat/Basic Charakter Spritesheet.png"),
			]);

			if (disposed || !containerRef.current) {
				app.destroy();
				return;
			}

			assetsRef.current = createRoomAssets(Pixi, grassSheet, catSheet);
			app.stage.sortableChildren = true;
			app.canvas.className = "h-full w-full";
			containerRef.current.appendChild(app.canvas);
			appRef.current = app;
			setIsReady(true);
		};

		void setup();

		return () => {
			disposed = true;
			appRef.current?.destroy(true);
			appRef.current = null;
			pixiRef.current = null;
			assetsRef.current = null;
		};
	}, []);

	useEffect(() => {
		const app = appRef.current;
		const Pixi = pixiRef.current;
		const assets = assetsRef.current;
		if (!app || !Pixi || !assets || !isReady) {
			return;
		}

		app.renderer.resize(size.width, size.height);
		app.stage.removeChildren();
		app.stage.eventMode = "static";
		app.stage.hitArea = app.screen;

		drawScene(Pixi, app, assets, size.width, size.height);

		const activeUserIds = new Set(members.map((member) => member.userId));
		for (const userId of displayedPositionsRef.current.keys()) {
			if (!activeUserIds.has(userId)) {
				displayedPositionsRef.current.delete(userId);
			}
		}
		for (const userId of catAnimationStateRef.current.keys()) {
			if (!activeUserIds.has(userId)) {
				catAnimationStateRef.current.delete(userId);
			}
		}

		const catLayer = new Pixi.Container();
		catLayer.sortableChildren = true;
		catLayer.zIndex = 1000;
		app.stage.addChild(catLayer);

		const animatedCats: Array<{
			userId: string;
			cat: PixiContainer;
			sprite: PixiSprite;
			target: CanvasPosition;
			animation: CatAnimationState;
		}> = [];

		members.forEach((member, index) => {
			const isOwnCat = member.userId === currentUserId;
			const position = getMemberPosition(member, index, size.width, size.height);
			const animation = catAnimationStateRef.current.get(member.userId) ?? {
				direction: "south",
				action: "idle",
				frameIndex: 0,
				frameTimer: 0,
			};
			catAnimationStateRef.current.set(member.userId, animation);
			const { cat, sprite } = drawCat(Pixi, member, assets.catFrames[animation.direction][animation.action][animation.frameIndex], isOwnCat);
			const displayedPosition = displayedPositionsRef.current.get(member.userId) ?? position;
			cat.position.set(displayedPosition.x, displayedPosition.y);
			cat.zIndex = displayedPosition.y;

			if (isOwnCat) {
				cat.eventMode = "static";
				cat.cursor = CAT_CURSOR;
			}

			catLayer.addChild(cat);
			animatedCats.push({
				userId: member.userId,
				cat,
				sprite,
				target: position,
				animation,
			});
		});

		const animateCats = () => {
			const deltaMS = app.ticker.deltaMS || 16.67;
			const maxDistance = (CAT_MOVE_SPEED * deltaMS) / 1000;
			animatedCats.forEach(({ userId, cat, sprite, target, animation }) => {
				const dx = target.x - cat.x;
				const dy = target.y - cat.y;
				const isMoving = Math.abs(dx) >= 0.6 || Math.abs(dy) >= 0.6;
				const nextAction: CatAction = isMoving ? "walk" : "idle";
				const nextDirection = isMoving ? getDirectionFromDelta(dx, dy, animation.direction) : animation.direction;

				if (animation.action !== nextAction || animation.direction !== nextDirection) {
					animation.action = nextAction;
					animation.direction = nextDirection;
					animation.frameIndex = 0;
					animation.frameTimer = 0;
				}

				animation.frameTimer += deltaMS;
				const frameMS = animation.action === "walk" ? WALK_FRAME_MS : IDLE_FRAME_MS;
				if (animation.frameTimer >= frameMS) {
					animation.frameTimer %= frameMS;
					animation.frameIndex = (animation.frameIndex + 1) % 2;
				}
				sprite.texture = assets.catFrames[animation.direction][animation.action][animation.frameIndex];

				if (!isMoving) {
					cat.position.set(target.x, target.y);
				} else {
					const nextPosition = moveToward({ x: cat.x, y: cat.y }, target, maxDistance);
					cat.position.set(nextPosition.x, nextPosition.y);
				}

				cat.zIndex = cat.y;
				displayedPositionsRef.current.set(userId, {
					x: cat.x,
					y: cat.y,
				});
			});
		};

		app.ticker.add(animateCats);

		const handlePointerDown = (event: PixiPointerEvent) => {
			const x = clamp(event.global.x, CAT_PADDING_X, Math.max(CAT_PADDING_X, size.width - CAT_PADDING_X));
			const y = clamp(event.global.y, CAT_PADDING_TOP, Math.max(CAT_PADDING_TOP, size.height - CAT_PADDING_BOTTOM));
			onMoveCat(x, y);
		};

		const stageEvents = app.stage as unknown as PixiEventTarget;
		stageEvents.addEventListener("pointerdown", handlePointerDown);

		return () => {
			(app.ticker as PixiTicker | null)?.remove(animateCats);
			stageEvents.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [currentUserId, isReady, members, onMoveCat, size.height, size.width]);

	return (
		<div className="relative h-full min-h-[520px] overflow-hidden bg-[#b8e986]">
			<div ref={containerRef} className="absolute inset-0" />
			{members.length === 0 ? (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-3xl text-[#315227]">
					loading...
				</div>
			) : null}
		</div>
	);
};
