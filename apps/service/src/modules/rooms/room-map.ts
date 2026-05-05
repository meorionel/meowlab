export type RoomPosition = {
	x: number;
	y: number;
};

export type RoomTileId = string;
export type RoomTile = RoomTileId | null;
export type RoomBackground = {
	texture: "water";
};
export type RoomRenderLayer = "groundDeco" | "sort" | "top";
export type RoomObjectPart = {
	tileId: RoomTileId;
	layer: RoomRenderLayer;
	rowOffset?: number;
	columnOffset?: number;
	depthRowOffset?: number;
};
export type RoomObjectCollisionCell = {
	rowOffset: number;
	columnOffset: number;
};
export type RoomObjectDefinition = {
	label: string;
	parts: RoomObjectPart[];
	collision?: RoomObjectCollisionCell[];
};
export type RoomObjectInstance = {
	id: string;
	type: string;
	row: number;
	column: number;
};
export type RoomMap = {
	tileSize: number;
	rows: number;
	columns: number;
	background: RoomBackground;
	terrain: RoomTile[][];
	groundDeco: RoomTile[][];
	collision: boolean[][];
	objects: RoomObjectInstance[];
	objectCatalog: Record<string, RoomObjectDefinition>;
};

const TERRAIN_MAP = [
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, "00", "01", "01", "01", "01", "01", "02", null, null, null, null, null, null],
	[null, null, "00", "26", "52", "11", "11", "11", "65", "25", "02", null, null, null, null, null],
	[null, null, "10", "11", "65", "11", "61", "11", "11", "11", "25", "01", "01", "02", null, null],
	[null, null, "10", "11", "11", "11", "11", "11", "11", "11", "11", "11", "54", "12", null, null],
	[null, null, "10", "11", "61", "11", "11", "11", "65", "11", "61", "11", "11", "12", null, null],
	[null, null, "10", "11", "60", "11", "11", "11", "60", "11", "52", "11", "11", "12", null, null],
	[null, null, "10", "11", "11", "11", "11", "61", "11", "11", "11", "11", "61", "12", null, null],
	[null, null, "10", "11", "61", "11", "11", "11", "11", "11", "11", "11", "11", "12", null, null],
	[null, null, "10", "11", "11", "62", "11", "11", "62", "11", "11", "60", "11", "12", null, null],
	[null, null, "20", "16", "52", "11", "11", "55", "11", "11", "11", "55", "50", "12", null, null],
	[null, null, null, "20", "21", "21", "21", "21", "16", "61", "11", "50", "15", "22", null, null],
	[null, null, null, null, null, null, null, null, "20", "21", "21", "21", "22", null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
] satisfies RoomTile[][];

const SOURCE_OBJECT_MAP = [
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, "48", null, null, null, null],
	[null, null, null, null, null, "30", "31", "30", "30", null, null, null, "46", null, null, null],
	[null, null, null, "00", null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, "10", null, "30", "30", "31", null, "05", null, "18", null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, "06", "17", null, null, null],
	[null, null, null, null, null, null, null, null, null, "05", "06", null, null, null, null, null],
	[null, null, null, null, null, "08", null, "27", null, null, null, null, "37", null, null, null],
	[null, null, null, null, "07", null, null, null, "26", null, "35", "37", null, null, null, null],
	[null, null, null, null, "03", "04", null, null, null, null, null, "35", "37", null, null, null],
	[null, null, null, null, "13", "14", null, "43", "44", null, null, null, null, null, null, null],
	[null, "45", null, null, null, null, null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, "47", null, null, null, null, null, null, null, null, null, null],
	[null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
] satisfies RoomTile[][];

const BLOCKING_OBJECT_TILE_IDS = new Set<RoomTileId>(["10", "11", "12", "13", "14", "17", "18"]);
const TOP_OBJECT_TILE_IDS = new Set<RoomTileId>(["00", "01", "02", "03", "04", "28", "30", "31", "40", "41", "42", "43"]);
const GROUND_DECO_OBJECT_TILE_IDS = new Set<RoomTileId>(["05", "06", "07", "08", "26", "27", "35", "37", "44", "45", "46", "47", "48"]);

const ROOM_ROWS = TERRAIN_MAP.length;
const ROOM_COLUMNS = TERRAIN_MAP[0]?.length ?? 0;
const ROOM_TILE_SIZE = 32;
const ROOM_WIDTH = ROOM_COLUMNS * ROOM_TILE_SIZE;
const ROOM_HEIGHT = ROOM_ROWS * ROOM_TILE_SIZE;
const JOIN_PADDING = 12;

const OBJECT_CATALOG = createObjectCatalog(SOURCE_OBJECT_MAP);
const OBJECT_INSTANCES = createObjectInstances(SOURCE_OBJECT_MAP);
const COLLISION_MAP = createCollisionMap(TERRAIN_MAP, SOURCE_OBJECT_MAP);

export const ROOM_MAP_DATA = {
	tileSize: ROOM_TILE_SIZE,
	rows: ROOM_ROWS,
	columns: ROOM_COLUMNS,
	background: { texture: "water" },
	terrain: TERRAIN_MAP,
	groundDeco: createEmptyLayer(ROOM_ROWS, ROOM_COLUMNS),
	collision: COLLISION_MAP,
	objects: OBJECT_INSTANCES,
	objectCatalog: OBJECT_CATALOG,
} satisfies RoomMap;

const walkableTiles = ROOM_MAP_DATA.collision.flatMap((row, rowIndex) =>
	row.flatMap((isBlocked, columnIndex) => (!isBlocked ? [{ row: rowIndex, column: columnIndex }] : [])),
);

export function getRoomMap(): RoomMap {
	return {
		...ROOM_MAP_DATA,
		background: { ...ROOM_MAP_DATA.background },
		terrain: cloneLayer(ROOM_MAP_DATA.terrain),
		groundDeco: cloneLayer(ROOM_MAP_DATA.groundDeco),
		collision: ROOM_MAP_DATA.collision.map((row) => [...row]),
		objects: ROOM_MAP_DATA.objects.map((object) => ({ ...object })),
		objectCatalog: cloneObjectCatalog(ROOM_MAP_DATA.objectCatalog),
	};
}

export function isWalkableRoomPosition(position: RoomPosition) {
	if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
		return false;
	}

	if (position.x < 0 || position.x >= ROOM_WIDTH || position.y < 0 || position.y >= ROOM_HEIGHT) {
		return false;
	}

	const column = Math.floor(position.x / ROOM_TILE_SIZE);
	const row = Math.floor(position.y / ROOM_TILE_SIZE);
	return isWalkableRoomTile(row, column);
}

export function createJoinPosition(): RoomPosition {
	const tile = walkableTiles[Math.floor(Math.random() * walkableTiles.length)] ?? { row: 2, column: 3 };
	const innerSize = ROOM_TILE_SIZE - JOIN_PADDING * 2;

	return {
		x: Math.floor(tile.column * ROOM_TILE_SIZE + JOIN_PADDING + Math.random() * innerSize),
		y: Math.floor(tile.row * ROOM_TILE_SIZE + JOIN_PADDING + Math.random() * innerSize),
	};
}

export function clampToWalkableRoomPosition(position: RoomPosition): RoomPosition {
	if (isWalkableRoomPosition(position)) {
		return {
			x: Math.round(position.x),
			y: Math.round(position.y),
		};
	}

	const target = {
		x: Number.isFinite(position.x) ? clamp(position.x, 0, Math.max(0, ROOM_WIDTH - 1)) : ROOM_WIDTH / 2,
		y: Number.isFinite(position.y) ? clamp(position.y, 0, Math.max(0, ROOM_HEIGHT - 1)) : ROOM_HEIGHT / 2,
	};

	let nearest = walkableTiles[0] ?? { row: 0, column: 0 };
	let nearestDistance = Number.POSITIVE_INFINITY;

	for (const tile of walkableTiles) {
		const center = getTileCenter(tile.row, tile.column);
		const distance = Math.hypot(center.x - target.x, center.y - target.y);
		if (distance < nearestDistance) {
			nearest = tile;
			nearestDistance = distance;
		}
	}

	return getTileCenter(nearest.row, nearest.column);
}

function createObjectCatalog(sourceMap: RoomTile[][]): Record<string, RoomObjectDefinition> {
	const usedTileIds = new Set(sourceMap.flatMap((row) => row.filter((tile): tile is RoomTileId => Boolean(tile))));
	const catalog: Record<string, RoomObjectDefinition> = {};

	for (const tileId of usedTileIds) {
		const type = getObjectType(tileId);
		const layer = getObjectLayer(tileId);
		catalog[type] = {
			label: `Object ${tileId}`,
			parts: [
				{
					tileId,
					layer,
					depthRowOffset: layer === "sort" ? 1 : undefined,
				},
			],
			collision: BLOCKING_OBJECT_TILE_IDS.has(tileId) ? [{ rowOffset: 0, columnOffset: 0 }] : undefined,
		};
	}

	return catalog;
}

function createObjectInstances(sourceMap: RoomTile[][]): RoomObjectInstance[] {
	return sourceMap.flatMap((row, rowIndex) =>
		row.flatMap((tileId, columnIndex) =>
			tileId
				? [
						{
							id: `object-${rowIndex}-${columnIndex}`,
							type: getObjectType(tileId),
							row: rowIndex,
							column: columnIndex,
						},
					]
				: [],
		),
	);
}

function createCollisionMap(terrain: RoomTile[][], objectMap: RoomTile[][]) {
	return terrain.map((row, rowIndex) =>
		row.map((tileId, columnIndex) => {
			const objectTileId = objectMap[rowIndex]?.[columnIndex] ?? null;
			return !tileId || BLOCKING_OBJECT_TILE_IDS.has(objectTileId ?? "");
		}),
	);
}

function createEmptyLayer(rows: number, columns: number): RoomTile[][] {
	return Array.from({ length: rows }, () => Array.from({ length: columns }, () => null));
}

function cloneLayer(layer: RoomTile[][]): RoomTile[][] {
	return layer.map((row) => [...row]);
}

function cloneObjectCatalog(catalog: Record<string, RoomObjectDefinition>) {
	return Object.fromEntries(
		Object.entries(catalog).map(([key, value]) => [
			key,
			{
				...value,
				parts: value.parts.map((part) => ({ ...part })),
				collision: value.collision?.map((cell) => ({ ...cell })),
			},
		]),
	);
}

function getTileCenter(row: number, column: number): RoomPosition {
	return {
		x: column * ROOM_TILE_SIZE + ROOM_TILE_SIZE / 2,
		y: row * ROOM_TILE_SIZE + ROOM_TILE_SIZE / 2,
	};
}

function isWalkableRoomTile(row: number, column: number) {
	return ROOM_MAP_DATA.collision[row]?.[column] === false;
}

function getObjectLayer(tileId: RoomTileId): RoomRenderLayer {
	if (TOP_OBJECT_TILE_IDS.has(tileId)) {
		return "top";
	}

	if (GROUND_DECO_OBJECT_TILE_IDS.has(tileId)) {
		return "groundDeco";
	}

	return "sort";
}

function getObjectType(tileId: RoomTileId) {
	return `object_${tileId}`;
}

function clamp(value: number, min: number, max: number) {
	return Math.max(min, Math.min(max, value));
}
