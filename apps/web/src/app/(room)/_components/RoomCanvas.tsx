"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RoomMap, RoomMember, RoomState } from "@/shared/api/types";

type PixiModule = typeof import("pixi.js");
type PixiApplication = import("pixi.js").Application;
type PixiContainer = import("pixi.js").Container;
type PixiDisplayObject = import("pixi.js").ContainerChild;
type PixiSprite = import("pixi.js").Sprite;
type PixiText = import("pixi.js").Text;
type PixiTexture = import("pixi.js").Texture;
type PixiPointerEvent = import("pixi.js").FederatedPointerEvent;
type PixiEventTarget = {
	addEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
	removeEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
};
type PixiTicker = {
	remove: (fn: () => void) => void;
};
type RoomObjectSprites = Map<string, PixiSprite>;

type CanvasPosition = {
	x: number;
	y: number;
};
type TilePosition = {
	row: number;
	column: number;
};

type RoomViewport = {
	x: number;
	y: number;
	scale: number;
	tileSize: number;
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
	waterBase: PixiTexture;
	grassSheet: PixiTexture;
	objectSheet: PixiTexture;
	grassTiles: Map<string, PixiTexture>;
	objectTiles: Map<string, PixiTexture>;
	catFrames: Record<CatDirection, Record<CatAction, [PixiTexture, PixiTexture]>>;
};

type AnimatedCat = {
	userId: string;
	cat: PixiContainer;
	sprite: PixiSprite;
	label: PixiText;
	target: CanvasPosition;
	animation: CatAnimationState;
	isOwnCat: boolean;
};

type RoomScene = {
	roomMap: RoomMap;
	viewport: RoomViewport;
	depthLayer: PixiContainer;
	objectSprites: RoomObjectSprites;
	animatedCats: Map<string, AnimatedCat>;
};

type RoomCanvasProps = {
	roomState: RoomState | null;
	currentUserId: string;
	onMoveCat: (x: number, y: number) => void;
};

// 猫移动速度, 单位是"房间世界坐标像素 / 秒". 调大猫会走得更快.
const CAT_MOVE_SPEED = 170;

// Grass.png 里每个原始瓦片是 16x16; 房间逻辑尺寸和地图内容由后端 roomState.map 返回.
const GRASS_TILE_SIZE = 16;
const OBJECT_TILE_SIZE = 16;
const OBJECT_OCCLUDED_ALPHA = 0.45;
const BLOCKING_OBJECT_TILE_IDS = new Set(["10", "11", "12", "13", "14", "17", "18"]);
const OCCLUDING_OBJECT_TILE_IDS = new Set(["00", "10", "01", "02", "11", "12", "03", "04", "13", "14", "40", "41", "42", "43", "28", "38", "30", "31"]);
const OCCLUDING_OBJECT_PATTERNS = [
	[["00"], ["10"]],
	[
		["01", "02"],
		["11", "12"],
	],
	[
		["03", "04"],
		["13", "14"],
	],
	[["40", "41"]],
	[["42", "43"]],
	[["28"], ["38"]],
	[["30"]],
	[["31"]],
] as const;

// 地图在屏幕上的显示倍率. 想让整个岛屿显示变大/变小, 调这里就行, 不需要同步服务端.
// 建议用整数保持像素风清晰: 1 更小, 2 当前适中, 3 更大.
const ROOM_DISPLAY_SCALE = 1;

// 猫精灵图参数. CAT_TILE_SIZE 是源图每帧尺寸; CAT_SCALE 是画面里的显示倍率.
const CAT_TILE_SIZE = 48;
const CAT_SCALE = 2.35;

// 猫贴图锚点和文字/阴影相对猫脚底的位置. 调这些会影响猫与地面、名字的对齐.
const CAT_ANCHOR_Y = 0.68;
const CAT_SHADOW_Y = -4;
const CAT_LABEL_Y = -56;
const PIXEL_FONT_FAMILY = "BoutiqueBitmap9x9 1.6 R";

// 动画换帧间隔, 数值越小动画越快.
const IDLE_FRAME_MS = 420;
const WALK_FRAME_MS = 180;
const CAT_CURSOR = 'url("/game/ui/cursor/Catpaw.png") 0 0, pointer';

// 猫精灵图每一行对应的朝向.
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

const getRoomColumns = (map: RoomMap) => map.terrain[0]?.length ?? 0;
const getRoomWorldWidth = (map: RoomMap) => getRoomColumns(map) * map.tileSize;
const getRoomWorldHeight = (map: RoomMap) => map.terrain.length * map.tileSize;
const getTerrainTileId = (map: RoomMap, row: number, column: number) => map.terrain[row]?.[column] ?? null;
const getObjectTileId = (map: RoomMap, row: number, column: number) => map.objects?.[row]?.[column] ?? null;
const isWalkableTile = (map: RoomMap, row: number, column: number) => {
	const objectTileId = getObjectTileId(map, row, column);
	return Boolean(getTerrainTileId(map, row, column)) && !BLOCKING_OBJECT_TILE_IDS.has(objectTileId ?? "");
};
const getWalkableTiles = (map: RoomMap) =>
	map.terrain.flatMap((row, rowIndex) => row.flatMap((_value, columnIndex) => (isWalkableTile(map, rowIndex, columnIndex) ? [{ row: rowIndex, column: columnIndex }] : [])));

const isWalkableWorldPosition = (position: CanvasPosition, map: RoomMap) => {
	if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
		return false;
	}

	if (position.x < 0 || position.x >= getRoomWorldWidth(map) || position.y < 0 || position.y >= getRoomWorldHeight(map)) {
		return false;
	}

	return isWalkableTile(map, Math.floor(position.y / map.tileSize), Math.floor(position.x / map.tileSize));
};

const getRoomViewport = (width: number, height: number, map: RoomMap): RoomViewport => {
	const worldWidth = getRoomWorldWidth(map);
	const worldHeight = getRoomWorldHeight(map);
	const maxScale = Math.max(1, Math.floor(Math.min(width / worldWidth, height / worldHeight)));
	const scale = Math.min(ROOM_DISPLAY_SCALE, maxScale);
	const scaledWidth = worldWidth * scale;
	const scaledHeight = worldHeight * scale;

	return {
		x: Math.floor((width - scaledWidth) / 2),
		y: Math.floor((height - scaledHeight) / 2),
		scale,
		tileSize: map.tileSize * scale,
	};
};

const worldToScreen = (position: CanvasPosition, viewport: RoomViewport): CanvasPosition => ({
	x: viewport.x + position.x * viewport.scale,
	y: viewport.y + position.y * viewport.scale,
});

const screenToWorld = (position: CanvasPosition, viewport: RoomViewport): CanvasPosition => ({
	x: (position.x - viewport.x) / viewport.scale,
	y: (position.y - viewport.y) / viewport.scale,
});

const getTileKey = (row: number, column: number) => `${row}:${column}`;

const getWorldTile = (position: CanvasPosition, map: RoomMap) => ({
	row: Math.floor(position.y / map.tileSize),
	column: Math.floor(position.x / map.tileSize),
});

const getTileCenterPosition = (map: RoomMap, tile: TilePosition): CanvasPosition => ({
	x: tile.column * map.tileSize + map.tileSize / 2,
	y: tile.row * map.tileSize + map.tileSize / 2,
});

const getPathKey = (tile: TilePosition) => getTileKey(tile.row, tile.column);

const PATH_DIRECTIONS: TilePosition[] = [
	{ row: -1, column: 0 },
	{ row: 1, column: 0 },
	{ row: 0, column: -1 },
	{ row: 0, column: 1 },
];

const getMovementPath = (map: RoomMap, start: CanvasPosition, target: CanvasPosition) => {
	const startTile = getWorldTile(start, map);
	const targetTile = getWorldTile(target, map);

	if (startTile.row === targetTile.row && startTile.column === targetTile.column) {
		return [target];
	}

	if (!isWalkableTile(map, startTile.row, startTile.column) || !isWalkableTile(map, targetTile.row, targetTile.column)) {
		return [];
	}

	const queue: TilePosition[] = [startTile];
	const cameFrom = new Map<string, string | null>([[getPathKey(startTile), null]]);
	let cursor = 0;

	while (cursor < queue.length) {
		const current = queue[cursor];
		cursor += 1;

		if (!current) {
			continue;
		}

		if (current.row === targetTile.row && current.column === targetTile.column) {
			break;
		}

		for (const direction of PATH_DIRECTIONS) {
			const next = {
				row: current.row + direction.row,
				column: current.column + direction.column,
			};
			const key = getPathKey(next);
			if (cameFrom.has(key) || !isWalkableTile(map, next.row, next.column)) {
				continue;
			}

			cameFrom.set(key, getPathKey(current));
			queue.push(next);
		}
	}

	const targetKey = getPathKey(targetTile);
	if (!cameFrom.has(targetKey)) {
		return [];
	}

	const tiles: TilePosition[] = [];
	let key: string | null = targetKey;
	while (key) {
		const [row, column] = key.split(":").map(Number);
		tiles.push({ row: row ?? 0, column: column ?? 0 });
		key = cameFrom.get(key) ?? null;
	}
	tiles.reverse();

	return tiles.slice(1).map((tile, index, pathTiles) => (index === pathTiles.length - 1 ? target : getTileCenterPosition(map, tile)));
};

const getObjectPatternCells = (map: RoomMap, row: number, column: number) => {
	const tileId = getObjectTileId(map, row, column);
	if (!tileId) {
		return [];
	}

	for (const pattern of OCCLUDING_OBJECT_PATTERNS) {
		for (let patternRow = 0; patternRow < pattern.length; patternRow += 1) {
			const patternColumns = pattern[patternRow] ?? [];
			for (let patternColumn = 0; patternColumn < patternColumns.length; patternColumn += 1) {
				if (patternColumns[patternColumn] !== tileId) {
					continue;
				}

				const topRow = row - patternRow;
				const leftColumn = column - patternColumn;
				const cells: Array<{ row: number; column: number }> = [];
				let matches = true;

				for (let localRow = 0; localRow < pattern.length; localRow += 1) {
					const localColumns = pattern[localRow] ?? [];
					for (let localColumn = 0; localColumn < localColumns.length; localColumn += 1) {
						const cellRow = topRow + localRow;
						const cellColumn = leftColumn + localColumn;
						if (getObjectTileId(map, cellRow, cellColumn) !== localColumns[localColumn]) {
							matches = false;
							break;
						}
						cells.push({ row: cellRow, column: cellColumn });
					}

					if (!matches) {
						break;
					}
				}

				if (matches) {
					return cells;
				}
			}
		}
	}

	return [{ row, column }];
};

const getOccludingObjectCells = (map: RoomMap, row: number, column: number) => {
	const tileId = getObjectTileId(map, row, column);
	if (!tileId || !OCCLUDING_OBJECT_TILE_IDS.has(tileId)) {
		return [];
	}

	return getObjectPatternCells(map, row, column);
};

const updateObjectOcclusion = (objectSprites: RoomObjectSprites, map: RoomMap, positions: CanvasPosition[]) => {
	const occludedKeys = new Set<string>();
	positions.forEach((position) => {
		const { row, column } = getWorldTile(position, map);
		getOccludingObjectCells(map, row, column).forEach((cell) => {
			occludedKeys.add(getTileKey(cell.row, cell.column));
		});
	});

	objectSprites.forEach((sprite, key) => {
		sprite.alpha = occludedKeys.has(key) ? OBJECT_OCCLUDED_ALPHA : 1;
	});
};

const getFallbackMemberPosition = (member: RoomMember, index: number, map: RoomMap): CanvasPosition => {
	const walkableTiles = getWalkableTiles(map);
	const tile = walkableTiles[(hashString(member.userId) + index) % walkableTiles.length] ?? { row: 2, column: 3 };
	return {
		x: tile.column * map.tileSize + map.tileSize / 2,
		y: tile.row * map.tileSize + map.tileSize / 2,
	};
};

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

const createRoomAssets = (Pixi: PixiModule, grassSheet: PixiTexture, waterSheet: PixiTexture, objectSheet: PixiTexture, catSheet: PixiTexture): RoomAssets => ({
	waterBase: waterSheet,
	grassSheet,
	objectSheet,
	grassTiles: new Map(),
	objectTiles: new Map(),
	catFrames: createCatFrames(Pixi, catSheet),
});

const getGrassTexture = (Pixi: PixiModule, assets: RoomAssets, tileId: string) => {
	const cached = assets.grassTiles.get(tileId);
	if (cached) {
		return cached;
	}

	const texture = createTileTexture(Pixi, assets.grassSheet, tileId, GRASS_TILE_SIZE);
	assets.grassTiles.set(tileId, texture);
	return texture;
};

const getObjectTexture = (Pixi: PixiModule, assets: RoomAssets, tileId: string) => {
	const cached = assets.objectTiles.get(tileId);
	if (cached) {
		return cached;
	}

	const texture = createTileTexture(Pixi, assets.objectSheet, tileId, OBJECT_TILE_SIZE);
	assets.objectTiles.set(tileId, texture);
	return texture;
};

const getDirectionFromDelta = (dx: number, dy: number, fallback: CatDirection) => {
	if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
		return fallback;
	}

	if (Math.abs(dx) > Math.abs(dy)) {
		return dx > 0 ? "east" : "west";
	}

	return dy > 0 ? "south" : "north";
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

const getMemberPosition = (member: RoomMember, index: number, map: RoomMap) => {
	if (typeof member.position?.x === "number" && typeof member.position?.y === "number") {
		const position = {
			x: member.position.x,
			y: member.position.y,
		};

		if (isWalkableWorldPosition(position, map)) {
			return position;
		}
	}

	return getFallbackMemberPosition(member, index, map);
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

const drawScene = (
	Pixi: PixiModule,
	app: import("pixi.js").Application,
	assets: RoomAssets,
	width: number,
	height: number,
	map: RoomMap,
	viewport: RoomViewport,
) => {
	const textureScale = (map.tileSize / GRASS_TILE_SIZE) * viewport.scale;
	const water = new Pixi.TilingSprite({
		texture: assets.waterBase,
		width,
		height,
	});
	water.tileScale.set(textureScale);
	app.stage.addChild(water);

	const island = new Pixi.Container();
	island.zIndex = 1;
	for (let row = 0; row < map.terrain.length; row += 1) {
		for (let column = 0; column < getRoomColumns(map); column += 1) {
			const x = viewport.x + column * viewport.tileSize;
			const y = viewport.y + row * viewport.tileSize;
			const tileId = getTerrainTileId(map, row, column);
			const texture = tileId ? getGrassTexture(Pixi, assets, tileId) : null;

			if (!texture) {
				continue;
			}

			const tile = new Pixi.Sprite(texture);
			tile.position.set(x, y);
			tile.scale.set(textureScale);
			island.addChild(tile);
		}
	}
	app.stage.addChild(island);
};

const getObjectDepth = (map: RoomMap, row: number, column: number, viewport: RoomViewport) => {
	const cells = getObjectPatternCells(map, row, column);
	const bottomRow = cells.reduce((maxRow, cell) => Math.max(maxRow, cell.row), row);
	return viewport.y + (bottomRow + 1) * viewport.tileSize;
};

const drawObjectLayer = (Pixi: PixiModule, depthLayer: PixiContainer, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
	const textureScale = (map.tileSize / OBJECT_TILE_SIZE) * viewport.scale;
	const objectSprites: RoomObjectSprites = new Map();

	for (let row = 0; row < map.terrain.length; row += 1) {
		for (let column = 0; column < getRoomColumns(map); column += 1) {
			const tileId = getObjectTileId(map, row, column);
			if (!tileId) {
				continue;
			}

			const tile = new Pixi.Sprite(getObjectTexture(Pixi, assets, tileId));
			tile.position.set(viewport.x + column * viewport.tileSize, viewport.y + row * viewport.tileSize);
			tile.scale.set(textureScale);
			tile.zIndex = getObjectDepth(map, row, column, viewport);
			depthLayer.addChild(tile);
			objectSprites.set(getTileKey(row, column), tile);
		}
	}

	return objectSprites;
};

const drawCat = (Pixi: PixiModule, member: RoomMember, texture: PixiTexture, isOwnCat: boolean, viewportScale: number) => {
	const cat = new Pixi.Container();

	const shadow = new Pixi.Graphics();
	shadow
		.ellipse(0, CAT_SHADOW_Y * viewportScale, (isOwnCat ? 18 : 16) * viewportScale, (isOwnCat ? 6 : 5) * viewportScale)
		.fill({ color: 0x22401f, alpha: 0.16 });

	const sprite = new Pixi.Sprite(texture);
	sprite.anchor.set(0.5, CAT_ANCHOR_Y);
	sprite.scale.set((isOwnCat ? CAT_SCALE : CAT_SCALE * 0.94) * viewportScale);

	const label = new Pixi.Text({
		text: member.cat.name || member.uid,
		style: {
			fontFamily: PIXEL_FONT_FAMILY,
			fontSize: 14 * viewportScale,
			fontWeight: "700",
			fill: 0x21351d,
			stroke: {
				color: 0xf7ffe8,
				width: 4 * viewportScale,
			},
		},
	});
	label.anchor.set(0.5);
	label.y = CAT_LABEL_Y * viewportScale;

	cat.addChild(shadow, sprite, label);
	return { cat, sprite, label };
};

const safeDestroyDisplayObject = (child: PixiDisplayObject, options?: { children?: boolean }) => {
	if (child.destroyed) {
		return;
	}

	try {
		child.destroy(options);
	} catch {
		try {
			if (!child.destroyed) {
				child.destroy();
			}
		} catch {}
	}
};

const safeDestroyApplication = (app: PixiApplication) => {
	const canvas = app.canvas;

	try {
		app.ticker.stop();
	} catch {}

	try {
		destroyPixiChildren(app.stage.removeChildren());
	} catch {}

	try {
		app.destroy({ removeView: true }, false);
	} catch {
		canvas.parentElement?.removeChild(canvas);
	}
};

const destroyPixiChildren = (children: PixiDisplayObject[]) => {
	children.forEach((child) => {
		safeDestroyDisplayObject(child, { children: true });
	});
};

const getSceneDisplayedCatPositions = (scene: RoomScene, displayedPositions: Map<string, CanvasPosition>) =>
	Array.from(scene.animatedCats.values()).map(({ userId, target }) => displayedPositions.get(userId) ?? target);

const getInitialCatAnimation = (): CatAnimationState => ({
	direction: "south",
	action: "idle",
	frameIndex: 0,
	frameTimer: 0,
});

const positionCat = (cat: PixiContainer, position: CanvasPosition, viewport: RoomViewport) => {
	const screenPosition = worldToScreen(position, viewport);
	cat.position.set(screenPosition.x, screenPosition.y);
	cat.zIndex = screenPosition.y;
};

const destroyAnimatedCat = (scene: RoomScene, animatedCat: AnimatedCat) => {
	if (animatedCat.cat.destroyed) {
		return;
	}

	try {
		if (animatedCat.cat.parent === scene.depthLayer) {
			scene.depthLayer.removeChild(animatedCat.cat);
		}
	} catch {}

	safeDestroyDisplayObject(animatedCat.cat, { children: true });
};

const syncSceneMembers = (
	Pixi: PixiModule,
	assets: RoomAssets,
	scene: RoomScene,
	members: RoomMember[],
	currentUserId: string,
	displayedPositions: Map<string, CanvasPosition>,
	catAnimationStates: Map<string, CatAnimationState>,
) => {
	const activeUserIds = new Set(members.map((member) => member.userId));
	for (const [userId, animatedCat] of scene.animatedCats) {
		if (!activeUserIds.has(userId)) {
			destroyAnimatedCat(scene, animatedCat);
			scene.animatedCats.delete(userId);
			displayedPositions.delete(userId);
			catAnimationStates.delete(userId);
		}
	}

	members.forEach((member, index) => {
		const isOwnCat = member.userId === currentUserId;
		const target = getMemberPosition(member, index, scene.roomMap);
		let animatedCat = scene.animatedCats.get(member.userId);

		if (animatedCat && animatedCat.isOwnCat !== isOwnCat) {
			destroyAnimatedCat(scene, animatedCat);
			scene.animatedCats.delete(member.userId);
			animatedCat = undefined;
		}

		const animation = catAnimationStates.get(member.userId) ?? getInitialCatAnimation();
		catAnimationStates.set(member.userId, animation);

		if (!animatedCat) {
			const { cat, sprite, label } = drawCat(
				Pixi,
				member,
				assets.catFrames[animation.direction][animation.action][animation.frameIndex],
				isOwnCat,
				scene.viewport.scale,
			);
			const displayedPosition = displayedPositions.get(member.userId) ?? target;
			positionCat(cat, displayedPosition, scene.viewport);

			if (isOwnCat) {
				cat.eventMode = "static";
				cat.cursor = CAT_CURSOR;
			}

			animatedCat = {
				userId: member.userId,
				cat,
				sprite,
				label,
				target,
				animation,
				isOwnCat,
			};
			scene.animatedCats.set(member.userId, animatedCat);
			scene.depthLayer.addChild(cat);
			return;
		}

		animatedCat.target = target;
		animatedCat.animation = animation;
		const nextLabel = member.cat.name || member.uid;
		if (animatedCat.label.text !== nextLabel) {
			animatedCat.label.text = nextLabel;
		}
	});

	updateObjectOcclusion(scene.objectSprites, scene.roomMap, getSceneDisplayedCatPositions(scene, displayedPositions));
};

const animateSceneCats = (scene: RoomScene, assets: RoomAssets, displayedPositions: Map<string, CanvasPosition>, deltaMS: number) => {
	const maxDistance = (CAT_MOVE_SPEED * deltaMS) / 1000;
	scene.animatedCats.forEach(({ userId, cat, sprite, target, animation }) => {
		const displayedPosition = displayedPositions.get(userId) ?? target;
		const movementPath = getMovementPath(scene.roomMap, displayedPosition, target);
		const movementTarget = movementPath[0] ?? displayedPosition;
		const dx = movementTarget.x - displayedPosition.x;
		const dy = movementTarget.y - displayedPosition.y;
		const isMoving = movementPath.length > 0 && (Math.abs(dx) >= 0.6 || Math.abs(dy) >= 0.6);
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

		const nextPosition = isMoving ? moveToward(displayedPosition, movementTarget, maxDistance) : displayedPosition;
		positionCat(cat, nextPosition, scene.viewport);
		displayedPositions.set(userId, nextPosition);
	});
	updateObjectOcclusion(scene.objectSprites, scene.roomMap, getSceneDisplayedCatPositions(scene, displayedPositions));
};

export const RoomCanvas = ({ roomState, currentUserId, onMoveCat }: RoomCanvasProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<import("pixi.js").Application | null>(null);
	const pixiRef = useRef<PixiModule | null>(null);
	const assetsRef = useRef<RoomAssets | null>(null);
	const sceneRef = useRef<RoomScene | null>(null);
	const roomMapRef = useRef<RoomMap | null>(null);
	const membersRef = useRef<RoomMember[]>([]);
	const onMoveCatRef = useRef(onMoveCat);
	const displayedPositionsRef = useRef(new Map<string, CanvasPosition>());
	const catAnimationStateRef = useRef(new Map<string, CatAnimationState>());
	const [isReady, setIsReady] = useState(false);
	const [size, setSize] = useState({ width: 1200, height: 720 });

	const members = useMemo(() => roomState?.members ?? [], [roomState?.members]);
	const roomMap = roomState?.map ?? null;
	const roomMapKey = roomMap ? JSON.stringify(roomMap) : "";

	useEffect(() => {
		roomMapRef.current = roomMap;
	}, [roomMap]);

	useEffect(() => {
		membersRef.current = members;
	}, [members]);

	useEffect(() => {
		onMoveCatRef.current = onMoveCat;
	}, [onMoveCat]);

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
			setIsReady(true);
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
			return;
		}

		app.renderer.resize(size.width, size.height);
		destroyPixiChildren(app.stage.removeChildren());
		sceneRef.current = null;
		displayedPositionsRef.current.clear();
		catAnimationStateRef.current.clear();

		if (!sceneMap || !roomMapKey) {
			return;
		}

		app.stage.eventMode = "static";
		app.stage.hitArea = app.screen;

		const viewport = getRoomViewport(size.width, size.height, sceneMap);
		drawScene(Pixi, app, assets, size.width, size.height, sceneMap, viewport);

		const depthLayer = new Pixi.Container();
		depthLayer.sortableChildren = true;
		depthLayer.zIndex = 1000;
		app.stage.addChild(depthLayer);
		const objectSprites = drawObjectLayer(Pixi, depthLayer, assets, sceneMap, viewport);
		const scene: RoomScene = {
			roomMap: sceneMap,
			viewport,
			depthLayer,
			objectSprites,
			animatedCats: new Map(),
		};
		sceneRef.current = scene;
		syncSceneMembers(Pixi, assets, scene, membersRef.current, currentUserId, displayedPositionsRef.current, catAnimationStateRef.current);

		const animateCats = () => {
			const currentScene = sceneRef.current;
			if (!currentScene) {
				return;
			}

			animateSceneCats(currentScene, assets, displayedPositionsRef.current, app.ticker.deltaMS || 16.67);
		};

		app.ticker.add(animateCats);

		const handlePointerDown = (event: PixiPointerEvent) => {
			const currentScene = sceneRef.current;
			if (!currentScene) {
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
			stageEvents.removeEventListener("pointerdown", handlePointerDown);
			if (sceneRef.current === scene) {
				sceneRef.current = null;
			}
		};
	}, [currentUserId, isReady, roomMapKey, size.height, size.width]);

	useEffect(() => {
		const Pixi = pixiRef.current;
		const assets = assetsRef.current;
		const scene = sceneRef.current;
		if (!Pixi || !assets || !scene || !isReady) {
			return;
		}

		syncSceneMembers(Pixi, assets, scene, members, currentUserId, displayedPositionsRef.current, catAnimationStateRef.current);
	}, [currentUserId, isReady, members]);

	return (
		<div className="relative h-full min-h-[520px] overflow-hidden bg-[#8cc5cf]">
			<div ref={containerRef} className="absolute inset-0" />
			{members.length === 0 ? (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-3xl text-[#315227]">
					loading...
				</div>
			) : null}
		</div>
	);
};
