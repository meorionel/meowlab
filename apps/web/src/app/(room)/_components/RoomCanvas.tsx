"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RoomMap, RoomMember, RoomObjectInstance, RoomObjectPart, RoomRenderLayer, RoomState } from "@/shared/api/types";

type PixiModule = typeof import("pixi.js");
type PixiApplication = import("pixi.js").Application;
type PixiContainer = import("pixi.js").Container;
type PixiDisplayObject = import("pixi.js").ContainerChild;
type PixiGraphics = import("pixi.js").Graphics;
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

type CatMovementPlan = {
	targetKey: string;
	steps: CanvasPosition[];
	stepIndex: number;
};

type CatJumpState = {
	elapsedMS: number;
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
	body: PixiContainer;
	shadow: PixiGraphics;
	sprite: PixiSprite;
	label: PixiText;
	target: CanvasPosition;
	animation: CatAnimationState;
	movementPlan: CatMovementPlan | null;
	jump: CatJumpState | null;
	pomodoroDoubleJump: boolean;
	isOwnCat: boolean;
};

type ConditionalObjectSprite = {
	sprite: PixiSprite;
	tileId: string;
	row: number;
	column: number;
	baseZIndex: number;
};

type ConditionalObjectGroup = {
	cells: string[];
	sprites: ConditionalObjectSprite[];
	isOccluded: boolean;
};

type RoomSceneLayers = {
	background: PixiContainer;
	terrain: PixiContainer;
	groundDeco: PixiContainer;
	sort: PixiContainer;
	top: PixiContainer;
	effects: PixiContainer;
	debug: PixiContainer;
};

type RuntimeObjectDefinition = {
	parts: RoomObjectPart[];
};

type RoomScene = {
	roomMap: RoomMap;
	viewport: RoomViewport;
	layers: RoomSceneLayers;
	conditionalObjectGroups: ConditionalObjectGroup[];
	animatedCats: Map<string, AnimatedCat>;
	occlusionTileSignature: string;
};

type PomodoroTimerDisplayState = {
	remainingSeconds: number;
	totalSeconds: number;
};

type RoomCanvasProps = {
	roomState: RoomState | null;
	currentUserId: string;
	catJumpEvent: { userId: string; eventId: number } | null;
	pomodoroTimerStates: Map<string, PomodoroTimerDisplayState>;
	pomodoroCompleteEvent: { userId: string; eventId: number } | null;
	onMoveCat: (x: number, y: number) => void;
	onJumpCat: () => boolean;
	onReady?: (roomId: string) => void;
	onError?: (message: string) => void;
};

type RoomCanvasDebugSummary = {
	hasRoomState: boolean;
	roomId: string | null;
	hasMap: boolean;
	rows: number | null;
	columns: number | null;
	objectCount: number;
	catalogCount: number;
	groundDecoCount: number;
	blockedCount: number;
	memberCount: number;
	firstObjects: string[];
};

// 猫移动速度, 单位是"房间世界坐标像素 / 秒". 调大猫会走得更快.
const CAT_MOVE_SPEED = 170;

// Grass.png 里每个原始瓦片是 16x16; 房间逻辑尺寸和地图内容由后端 roomState.map 返回.
const GRASS_TILE_SIZE = 16;
const OBJECT_TILE_SIZE = 16;
const CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS = [
	["00", "10"],
	["01", "02", "11", "12"],
	["03", "04", "13", "14"],
	["30"],
	["31"],
];
const CONDITIONAL_OCCLUDING_OBJECT_TILE_IDS = new Set(CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS.flat());
const TOP_OBJECT_TILE_IDS = new Set(["28", "40", "41", "42", "43"]);
const GROUND_DECO_OBJECT_TILE_IDS = new Set(["05", "06", "07", "08", "26", "27", "35", "37", "44", "45", "46", "47", "48"]);
const CONDITIONAL_OBJECT_ALPHA = 0.45;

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
const CAT_JUMP_DURATION_MS = 420;
const CAT_JUMP_HEIGHT = 24;
const CAT_CLICK_HIT_WIDTH = 34;
const CAT_CLICK_HIT_HEIGHT = 40;
const CAT_CLICK_HIT_Y = -44;
const CAT_CURSOR = 'url("/game/ui/cursor/Catpaw.png") 0 0, pointer';
const DEBUG_ROOM_CANVAS_DEFAULT = false;
const ROOM_CANVAS_DEBUG_STORAGE_KEY = "meowlab:roomCanvasDebug";
const PIXI_RESOLUTION_CAP = 1;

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

const getRoomColumns = (map: RoomMap) => map.columns;
const getRoomWorldWidth = (map: RoomMap) => map.columns * map.tileSize;
const getRoomWorldHeight = (map: RoomMap) => map.rows * map.tileSize;
const getTerrainTileId = (map: RoomMap, row: number, column: number) => map.terrain[row]?.[column] ?? null;
const getGroundDecoTileId = (map: RoomMap, row: number, column: number) => map.groundDeco[row]?.[column] ?? null;
const isWalkableTile = (map: RoomMap, row: number, column: number) => map.collision[row]?.[column] === false;
const getWalkableTiles = (map: RoomMap) =>
	map.collision.flatMap((row, rowIndex) => row.flatMap((isBlocked, columnIndex) => (!isBlocked ? [{ row: rowIndex, column: columnIndex }] : [])));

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

const getPositionKey = (position: CanvasPosition) => `${position.x}:${position.y}`;

const getInitialDebugVisibility = () => {
	if (typeof window === "undefined") {
		return DEBUG_ROOM_CANVAS_DEFAULT;
	}

	try {
		const storedValue = window.localStorage.getItem(ROOM_CANVAS_DEBUG_STORAGE_KEY);
		return storedValue === "1" || storedValue === "true";
	} catch {
		return DEBUG_ROOM_CANVAS_DEFAULT;
	}
};

const persistDebugVisibility = (isVisible: boolean) => {
	try {
		window.localStorage.setItem(ROOM_CANVAS_DEBUG_STORAGE_KEY, isVisible ? "1" : "0");
	} catch {}
};

const getPixiResolution = () => Math.min(window.devicePixelRatio || 1, PIXI_RESOLUTION_CAP);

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

const createLayer = (Pixi: PixiModule, zIndex: number, sortableChildren = false) => {
	const layer = new Pixi.Container();
	layer.zIndex = zIndex;
	layer.sortableChildren = sortableChildren;
	return layer;
};

const createSceneLayers = (Pixi: PixiModule, app: PixiApplication): RoomSceneLayers => {
	const layers = {
		background: createLayer(Pixi, 0),
		terrain: createLayer(Pixi, 100),
		groundDeco: createLayer(Pixi, 200),
		sort: createLayer(Pixi, 300, true),
		top: createLayer(Pixi, 400, true),
		effects: createLayer(Pixi, 500, true),
		debug: createLayer(Pixi, 900, true),
	};

	app.stage.addChild(layers.background, layers.terrain, layers.groundDeco, layers.sort, layers.top, layers.effects, layers.debug);
	return layers;
};

const drawTileSprite = (Pixi: PixiModule, layer: PixiContainer, texture: PixiTexture, row: number, column: number, tileSize: number, sourceTileSize: number, viewport: RoomViewport) => {
	const textureScale = (tileSize / sourceTileSize) * viewport.scale;
	const tile = new Pixi.Sprite(texture);
	tile.position.set(viewport.x + column * viewport.tileSize, viewport.y + row * viewport.tileSize);
	tile.scale.set(textureScale);
	layer.addChild(tile);
	return tile;
};

const drawTerrainLayer = (Pixi: PixiModule, layer: PixiContainer, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
	for (let row = 0; row < map.rows; row += 1) {
		for (let column = 0; column < getRoomColumns(map); column += 1) {
			const tileId = getTerrainTileId(map, row, column);
			if (!tileId) {
				continue;
			}

			drawTileSprite(Pixi, layer, getGrassTexture(Pixi, assets, tileId), row, column, map.tileSize, GRASS_TILE_SIZE, viewport);
		}
	}
};

const drawGroundDecoLayer = (Pixi: PixiModule, layer: PixiContainer, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
	for (let row = 0; row < map.rows; row += 1) {
		for (let column = 0; column < getRoomColumns(map); column += 1) {
			const tileId = getGroundDecoTileId(map, row, column);
			if (!tileId) {
				continue;
			}

			drawTileSprite(Pixi, layer, getObjectTexture(Pixi, assets, tileId), row, column, map.tileSize, OBJECT_TILE_SIZE, viewport);
		}
	}
};

const getObjectPartDepth = (object: RoomObjectInstance, part: RoomObjectPart, viewport: RoomViewport) => {
	const row = object.row + (part.rowOffset ?? 0) + (part.depthRowOffset ?? 1);
	return viewport.y + row * viewport.tileSize;
};

const getObjectLayer = (layers: RoomSceneLayers, layerName: RoomRenderLayer) => {
	if (layerName === "groundDeco") {
		return layers.groundDeco;
	}

	if (layerName === "top") {
		return layers.top;
	}

	return layers.sort;
};

const getObjectLayerName = (tileId: string): RoomRenderLayer => {
	if (CONDITIONAL_OCCLUDING_OBJECT_TILE_IDS.has(tileId)) {
		return "sort";
	}

	if (TOP_OBJECT_TILE_IDS.has(tileId)) {
		return "top";
	}

	if (GROUND_DECO_OBJECT_TILE_IDS.has(tileId)) {
		return "groundDeco";
	}

	return "sort";
};

const getObjectTileIdFromType = (objectType: string) => objectType.replace(/^object_/, "");

const createFallbackObjectDefinition = (object: RoomObjectInstance): RuntimeObjectDefinition | null => {
	const tileId = getObjectTileIdFromType(object.type);
	if (!tileId) {
		return null;
	}

	const layer = getObjectLayerName(tileId);
	return {
		parts: [
			{
				tileId,
				layer,
				depthRowOffset: layer === "sort" ? 1 : undefined,
			},
		],
	};
};

const drawObjectPart = (
	Pixi: PixiModule,
	layers: RoomSceneLayers,
	assets: RoomAssets,
	map: RoomMap,
	viewport: RoomViewport,
	object: RoomObjectInstance,
	part: RoomObjectPart,
	conditionalObjectSprites: ConditionalObjectSprite[],
) => {
	const isConditionalOccluder = CONDITIONAL_OCCLUDING_OBJECT_TILE_IDS.has(part.tileId);
	const layerName = isConditionalOccluder ? "sort" : part.layer;
	const layer = getObjectLayer(layers, layerName);
	const row = object.row + (part.rowOffset ?? 0);
	const column = object.column + (part.columnOffset ?? 0);
	const sprite = drawTileSprite(
		Pixi,
		layer,
		getObjectTexture(Pixi, assets, part.tileId),
		row,
		column,
		map.tileSize,
		OBJECT_TILE_SIZE,
		viewport,
	);
	sprite.zIndex = isConditionalOccluder ? viewport.y + row * viewport.tileSize - 1 : getObjectPartDepth(object, part, viewport);
	sprite.label = `${object.id}:${part.tileId}:${layerName}:${row},${column}`;

	if (isConditionalOccluder) {
		conditionalObjectSprites.push({
			sprite,
			tileId: part.tileId,
			row,
			column,
			baseZIndex: sprite.zIndex,
		});
	}
};

const getConditionalObjectGroupIndex = (tileId: string) => CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS.findIndex((group) => group.includes(tileId));

const areAdjacentTiles = (first: ConditionalObjectSprite, second: ConditionalObjectSprite) => Math.abs(first.row - second.row) + Math.abs(first.column - second.column) === 1;

const buildConditionalObjectGroups = (sprites: ConditionalObjectSprite[]): ConditionalObjectGroup[] => {
	const groups: ConditionalObjectGroup[] = [];
	const visited = new Set<number>();

	for (let index = 0; index < sprites.length; index += 1) {
		if (visited.has(index)) {
			continue;
		}

		const groupIndex = getConditionalObjectGroupIndex(sprites[index]?.tileId ?? "");
		const queue = [index];
		const component: ConditionalObjectSprite[] = [];
		visited.add(index);

		while (queue.length > 0) {
			const currentIndex = queue.shift();
			const current = typeof currentIndex === "number" ? sprites[currentIndex] : undefined;
			if (!current) {
				continue;
			}

			component.push(current);

			for (let nextIndex = 0; nextIndex < sprites.length; nextIndex += 1) {
				const next = sprites[nextIndex];
				if (!next || visited.has(nextIndex) || getConditionalObjectGroupIndex(next.tileId) !== groupIndex || !areAdjacentTiles(current, next)) {
					continue;
				}

				visited.add(nextIndex);
				queue.push(nextIndex);
			}
		}

		groups.push({
			cells: component.map(({ row, column }) => getTileKey(row, column)),
			sprites: component,
			isOccluded: false,
		});
	}

	return groups;
};

const drawObjects = (Pixi: PixiModule, layers: RoomSceneLayers, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
	const conditionalObjectSprites: ConditionalObjectSprite[] = [];

	for (const object of map.objects) {
		const catalogDefinition = map.objectCatalog[object.type];
		const definition = catalogDefinition ?? createFallbackObjectDefinition(object);
		if (!definition) {
			continue;
		}

		for (const part of definition.parts) {
			drawObjectPart(Pixi, layers, assets, map, viewport, object, part, conditionalObjectSprites);
		}
	}

	return buildConditionalObjectGroups(conditionalObjectSprites);
};

const drawScene = (Pixi: PixiModule, app: PixiApplication, assets: RoomAssets, width: number, height: number, map: RoomMap, viewport: RoomViewport) => {
	const layers = createSceneLayers(Pixi, app);
	const textureScale = (map.tileSize / GRASS_TILE_SIZE) * viewport.scale;
	const water = new Pixi.TilingSprite({
		texture: assets.waterBase,
		width,
		height,
	});
	water.tileScale.set(textureScale);
	layers.background.addChild(water);

	drawTerrainLayer(Pixi, layers.terrain, assets, map, viewport);
	drawGroundDecoLayer(Pixi, layers.groundDeco, assets, map, viewport);
	const conditionalObjectGroups = drawObjects(Pixi, layers, assets, map, viewport);

	return {
		layers,
		conditionalObjectGroups,
	};
};

const drawCat = (Pixi: PixiModule, member: RoomMember, texture: PixiTexture, isOwnCat: boolean, viewportScale: number) => {
	const body = new Pixi.Container();
	if (isOwnCat) {
		body.eventMode = "static";
		body.cursor = CAT_CURSOR;
		body.hitArea = new Pixi.Rectangle(
			(-CAT_CLICK_HIT_WIDTH * viewportScale) / 2,
			CAT_CLICK_HIT_Y * viewportScale,
			CAT_CLICK_HIT_WIDTH * viewportScale,
			CAT_CLICK_HIT_HEIGHT * viewportScale,
		);
	}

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

	body.addChild(shadow, sprite);
	return { body, shadow, sprite, label };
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
		// Let app.destroy handle children cleanup to avoid TexturePool corruption
		app.destroy({ removeView: true }, { children: true });
	} catch {
		try {
			canvas.parentElement?.removeChild(canvas);
		} catch {}
	}
};

const getInitialCatAnimation = (): CatAnimationState => ({
	direction: "south",
	action: "idle",
	frameIndex: 0,
	frameTimer: 0,
});

const positionCat = (animatedCat: Pick<AnimatedCat, "body" | "label">, position: CanvasPosition, viewport: RoomViewport) => {
	const screenPosition = worldToScreen(position, viewport);
	animatedCat.body.position.set(screenPosition.x, screenPosition.y);
	animatedCat.body.zIndex = screenPosition.y;
	animatedCat.label.position.set(screenPosition.x, screenPosition.y + CAT_LABEL_Y * viewport.scale);
	animatedCat.label.zIndex = screenPosition.y;
};

const startCatJump = (animatedCat: AnimatedCat) => {
	if (animatedCat.jump) {
		return;
	}

	animatedCat.jump = { elapsedMS: 0 };
};

const requestCatJump = (animatedCat: AnimatedCat, onJumpCat: () => boolean) => {
	if (!animatedCat.isOwnCat || animatedCat.jump) {
		return;
	}

	startCatJump(animatedCat);
	onJumpCat();
};

const updateCatJump = (animatedCat: AnimatedCat, deltaMS: number, viewport: RoomViewport) => {
	if (!animatedCat.jump) {
		animatedCat.sprite.y = 0;
		animatedCat.shadow.alpha = 1;
		animatedCat.shadow.scale.set(1);
		return;
	}

	animatedCat.jump.elapsedMS += deltaMS;
	const progress = Math.min(1, animatedCat.jump.elapsedMS / CAT_JUMP_DURATION_MS);
	const arc = Math.sin(progress * Math.PI);
	animatedCat.sprite.y = -Math.round(CAT_JUMP_HEIGHT * viewport.scale * arc);
	animatedCat.shadow.alpha = 1 - arc * 0.35;
	animatedCat.shadow.scale.set(1 - arc * 0.22, 1 - arc * 0.14);

	if (progress >= 1) {
		if (animatedCat.pomodoroDoubleJump) {
			animatedCat.pomodoroDoubleJump = false;
			animatedCat.jump = { elapsedMS: 0 };
			return;
		}

		animatedCat.jump = null;
		animatedCat.sprite.y = 0;
		animatedCat.shadow.alpha = 1;
		animatedCat.shadow.scale.set(1);
	}
};

const getDisplayedCatTileSignature = (scene: RoomScene, displayedPositions: Map<string, CanvasPosition>) => {
	const occupiedTiles: string[] = [];
	scene.animatedCats.forEach(({ userId, target }) => {
		const position = displayedPositions.get(userId) ?? target;
		const tile = getWorldTile(position, scene.roomMap);
		occupiedTiles.push(getTileKey(tile.row, tile.column));
	});

	occupiedTiles.sort();
	return occupiedTiles.join("|");
};

const updateConditionalObjectOcclusion = (scene: RoomScene, displayedPositions: Map<string, CanvasPosition>) => {
	const tileSignature = getDisplayedCatTileSignature(scene, displayedPositions);
	if (scene.occlusionTileSignature === tileSignature) {
		return;
	}
	scene.occlusionTileSignature = tileSignature;

	const occupiedTiles = new Set(tileSignature ? tileSignature.split("|") : []);
	scene.conditionalObjectGroups.forEach((group) => {
		const isCatInside = group.cells.some((cell) => occupiedTiles.has(cell));
		if (group.isOccluded === isCatInside) {
			return;
		}
		group.isOccluded = isCatInside;
		group.sprites.forEach(({ sprite, baseZIndex }) => {
			sprite.alpha = isCatInside ? CONDITIONAL_OBJECT_ALPHA : 1;
			sprite.zIndex = isCatInside ? baseZIndex + scene.viewport.tileSize + 2 : baseZIndex;
		});
	});
};

const getCatMovementPlan = (
	map: RoomMap,
	displayedPosition: CanvasPosition,
	target: CanvasPosition,
	currentPlan: CatMovementPlan | null,
): CatMovementPlan => {
	const targetKey = getPositionKey(target);
	if (currentPlan?.targetKey === targetKey) {
		return currentPlan;
	}

	return {
		targetKey,
		steps: getMovementPath(map, displayedPosition, target),
		stepIndex: 0,
	};
};

const destroyAnimatedCat = (scene: RoomScene, animatedCat: AnimatedCat) => {
	if (!animatedCat.body.destroyed) {
		try {
			if (scene.layers.sort && animatedCat.body.parent === scene.layers.sort) {
				scene.layers.sort.removeChild(animatedCat.body);
			}
		} catch {}
		safeDestroyDisplayObject(animatedCat.body, { children: true });
	}

	if (!animatedCat.label.destroyed) {
		try {
			if (scene.layers.effects && animatedCat.label.parent === scene.layers.effects) {
				scene.layers.effects.removeChild(animatedCat.label);
			}
		} catch {}
		safeDestroyDisplayObject(animatedCat.label);
	}
};

const syncSceneMembers = (
	Pixi: PixiModule,
	assets: RoomAssets,
	scene: RoomScene,
	members: RoomMember[],
	currentUserId: string,
	onJumpCat: () => boolean,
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
			const { body, shadow, sprite, label } = drawCat(
				Pixi,
				member,
				assets.catFrames[animation.direction][animation.action][animation.frameIndex],
				isOwnCat,
				scene.viewport.scale,
			);
			const displayedPosition = displayedPositions.get(member.userId) ?? target;

			const newAnimatedCat: AnimatedCat = {
				userId: member.userId,
				body,
				shadow,
				sprite,
				label,
				target,
				animation,
				movementPlan: null,
				jump: null,
				pomodoroDoubleJump: false,
				isOwnCat,
			};
			if (isOwnCat) {
				(body as unknown as PixiEventTarget).addEventListener("pointerdown", (event) => {
					event.stopPropagation();
					requestCatJump(newAnimatedCat, onJumpCat);
				});
			}
			positionCat(newAnimatedCat, displayedPosition, scene.viewport);
			scene.animatedCats.set(member.userId, newAnimatedCat);
			scene.layers.sort?.addChild(body);
			scene.layers.effects?.addChild(label);
			return;
		}

		if (getPositionKey(animatedCat.target) !== getPositionKey(target)) {
			animatedCat.movementPlan = null;
		}
		animatedCat.target = target;
		animatedCat.animation = animation;
		const nextLabel = member.cat.name || member.uid;
		if (animatedCat.label.text !== nextLabel) {
			animatedCat.label.text = nextLabel;
		}
	});

	updateConditionalObjectOcclusion(scene, displayedPositions);
};

const animateSceneCats = (scene: RoomScene, assets: RoomAssets, displayedPositions: Map<string, CanvasPosition>, deltaMS: number) => {
	const maxDistance = (CAT_MOVE_SPEED * deltaMS) / 1000;
	scene.animatedCats.forEach((animatedCat) => {
		try {
			const { userId, sprite, target, animation } = animatedCat;
			const displayedPosition = displayedPositions.get(userId) ?? target;
			const movementPlan = getCatMovementPlan(scene.roomMap, displayedPosition, target, animatedCat.movementPlan);
			animatedCat.movementPlan = movementPlan;

			const movementTarget = movementPlan.steps[movementPlan.stepIndex] ?? displayedPosition;
			const dx = movementTarget.x - displayedPosition.x;
			const dy = movementTarget.y - displayedPosition.y;
			const hasMovementStep = movementPlan.stepIndex < movementPlan.steps.length;
			const isMoving = hasMovementStep && (Math.abs(dx) >= 0.6 || Math.abs(dy) >= 0.6);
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

			const nextPosition = hasMovementStep ? moveToward(displayedPosition, movementTarget, maxDistance) : displayedPosition;
			if (hasMovementStep && nextPosition.x === movementTarget.x && nextPosition.y === movementTarget.y) {
				movementPlan.stepIndex += 1;
			}
			positionCat(animatedCat, nextPosition, scene.viewport);
			updateCatJump(animatedCat, deltaMS, scene.viewport);
			displayedPositions.set(userId, nextPosition);
		} catch {
			// Ignore errors during animation (e.g. Pixi internal state during HMR)
		}
	});
	updateConditionalObjectOcclusion(scene, displayedPositions);
};

const createRoomDebugSummary = (roomState: RoomState | null, members: RoomMember[]): RoomCanvasDebugSummary => {
	const map = roomState?.map ?? null;

	return {
		hasRoomState: Boolean(roomState),
		roomId: roomState?.roomId ?? null,
		hasMap: Boolean(map),
		rows: map?.rows ?? null,
		columns: map?.columns ?? null,
		objectCount: map?.objects?.length ?? 0,
		catalogCount: map ? Object.keys(map.objectCatalog ?? {}).length : 0,
		groundDecoCount: map?.groundDeco?.flat().filter(Boolean).length ?? 0,
		blockedCount: map?.collision?.flat().filter(Boolean).length ?? 0,
		memberCount: members.length,
		firstObjects: map?.objects?.slice(0, 6).map((object) => `${object.id}:${object.type}@${object.row},${object.column}`) ?? [],
	};
};

const RoomCanvasDebugPanel = ({
	summary,
	isReady,
	isVisible,
	size,
}: {
	summary: RoomCanvasDebugSummary;
	isReady: boolean;
	isVisible: boolean;
	size: { width: number; height: number };
}) => {
	if (!isVisible) {
		return null;
	}

	const rows = [
		["ready", String(isReady)],
		["room", summary.roomId ?? "null"],
		["map", summary.hasMap ? `${summary.rows ?? "?"} x ${summary.columns ?? "?"}` : "missing"],
		["members", String(summary.memberCount)],
		["objects", String(summary.objectCount)],
		["catalog", String(summary.catalogCount)],
		["groundDeco", String(summary.groundDecoCount)],
		["blocked", String(summary.blockedCount)],
		["canvas", `${size.width} x ${size.height}`],
	];

	return (
		<div className="pointer-events-none absolute left-3 top-3 z-[9999] w-[min(560px,calc(100%-24px))] overflow-hidden border-2 border-[#23411f] bg-[#f7ffe8]/95 font-mono text-[11px] leading-4 text-[#12311f] shadow-[0_3px_0_#23411f]">
			<div className="flex items-center justify-between gap-3 border-b-2 border-[#23411f] bg-[#ffd166] px-3 py-1.5">
				<strong className="text-xs">RoomCanvas Debug</strong>
				<span>F2 hide</span>
			</div>
			<div className="grid grid-cols-3 gap-px bg-[#23411f]/25 p-px">
				{rows.map(([label, value]) => (
					<div className="min-w-0 bg-[#f7ffe8] px-2 py-1" key={label}>
						<div className="uppercase text-[#45683a]">{label}</div>
						<div className="truncate font-bold">{value}</div>
					</div>
				))}
			</div>
			<div className="border-t-2 border-[#23411f] px-3 py-2">
				<div className="mb-1 uppercase text-[#45683a]">first objects</div>
				<div className="max-h-16 overflow-hidden break-words font-bold">{summary.firstObjects.join(" | ") || "none"}</div>
			</div>
		</div>
	);
};

export const RoomCanvas = ({ roomState, currentUserId, catJumpEvent, pomodoroTimerStates, pomodoroCompleteEvent, onMoveCat, onJumpCat, onReady, onError }: RoomCanvasProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<import("pixi.js").Application | null>(null);
	const pixiRef = useRef<PixiModule | null>(null);
	const assetsRef = useRef<RoomAssets | null>(null);
	const sceneRef = useRef<RoomScene | null>(null);
	const roomMapRef = useRef<RoomMap | null>(null);
	const membersRef = useRef<RoomMember[]>([]);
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
		(window as typeof window & { __MEOWLAB_ROOM_DEBUG__?: RoomCanvasDebugSummary }).__MEOWLAB_ROOM_DEBUG__ = debugSummary;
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
