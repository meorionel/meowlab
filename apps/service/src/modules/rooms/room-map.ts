export type RoomPosition = {
	x: number;
	y: number;
};

export type RoomTerrainTileId = string;
export type RoomTerrainTile = RoomTerrainTileId | null;
export type RoomObjectTileId = string;
export type RoomObjectTile = RoomObjectTileId | null;
export type RoomMap = {
	tileSize: number;
	terrain: RoomTerrainTile[][];
	objects: RoomObjectTile[][];
};

export const ROOM_MAP_DATA = {
	tileSize: 32,
	terrain: [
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
	],
	objects: [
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
	],
} satisfies RoomMap;

export const ROOM_TILE_SIZE = ROOM_MAP_DATA.tileSize;
export const ROOM_TERRAIN_TILE_MAP = ROOM_MAP_DATA.terrain;
export const ROOM_OBJECT_TILE_MAP = ROOM_MAP_DATA.objects;
const BLOCKING_OBJECT_TILE_IDS = new Set<RoomObjectTileId>(["10", "11", "12", "13", "14", "17", "18"]);

const ROOM_ROWS = ROOM_TERRAIN_TILE_MAP.length;
const ROOM_COLUMNS = ROOM_TERRAIN_TILE_MAP[0]?.length ?? 0;
const ROOM_WIDTH = ROOM_COLUMNS * ROOM_TILE_SIZE;
const ROOM_HEIGHT = ROOM_ROWS * ROOM_TILE_SIZE;
const JOIN_PADDING = 12;

const walkableTiles = ROOM_TERRAIN_TILE_MAP.flatMap((row, rowIndex) =>
	row.flatMap((_value, columnIndex) => (isWalkableRoomTile(rowIndex, columnIndex) ? [{ row: rowIndex, column: columnIndex }] : [])),
);

export function getRoomMap(): RoomMap {
	return {
		tileSize: ROOM_TILE_SIZE,
		terrain: ROOM_TERRAIN_TILE_MAP.map((row) => [...row]),
		objects: ROOM_OBJECT_TILE_MAP.map((row) => [...row]),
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

function getTileCenter(row: number, column: number): RoomPosition {
	return {
		x: column * ROOM_TILE_SIZE + ROOM_TILE_SIZE / 2,
		y: row * ROOM_TILE_SIZE + ROOM_TILE_SIZE / 2,
	};
}

function isWalkableRoomTile(row: number, column: number) {
	const objectTileId = ROOM_OBJECT_TILE_MAP[row]?.[column];
	return Boolean(ROOM_TERRAIN_TILE_MAP[row]?.[column]) && !BLOCKING_OBJECT_TILE_IDS.has(objectTileId ?? "");
}

function clamp(value: number, min: number, max: number) {
	return Math.max(min, Math.min(max, value));
}
