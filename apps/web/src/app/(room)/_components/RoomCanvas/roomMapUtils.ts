import type { RoomMap, RoomMember } from "@/shared/api/types";
import type {
	CanvasPosition,
	CatDirection,
	TilePosition,
	RoomViewport,
} from "./RoomCanvas.types";
import {
	ROOM_DISPLAY_SCALE,
	PIXI_RESOLUTION_CAP,
	DEBUG_ROOM_CANVAS_DEFAULT,
	ROOM_CANVAS_DEBUG_STORAGE_KEY,
} from "./RoomCanvas.types";

export const hashString = (value: string) =>
	value.split("").reduce((total, char) => {
		return (total * 31 + char.charCodeAt(0)) >>> 0;
	}, 7);

export const getRoomColumns = (map: RoomMap) => map.columns;
export const getRoomWorldWidth = (map: RoomMap) => map.columns * map.tileSize;
export const getRoomWorldHeight = (map: RoomMap) => map.rows * map.tileSize;
export const getTerrainTileId = (map: RoomMap, row: number, column: number) => map.terrain[row]?.[column] ?? null;
export const getGroundDecoTileId = (map: RoomMap, row: number, column: number) => map.groundDeco[row]?.[column] ?? null;
export const isWalkableTile = (map: RoomMap, row: number, column: number) => map.collision[row]?.[column] === false;
export const getWalkableTiles = (map: RoomMap) =>
	map.collision.flatMap((row, rowIndex) => row.flatMap((isBlocked, columnIndex) => (!isBlocked ? [{ row: rowIndex, column: columnIndex }] : [])));

export const isWalkableWorldPosition = (position: CanvasPosition, map: RoomMap) => {
	if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
		return false;
	}

	if (position.x < 0 || position.x >= getRoomWorldWidth(map) || position.y < 0 || position.y >= getRoomWorldHeight(map)) {
		return false;
	}

	return isWalkableTile(map, Math.floor(position.y / map.tileSize), Math.floor(position.x / map.tileSize));
};

export const getRoomViewport = (width: number, height: number, map: RoomMap): RoomViewport => {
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

export const worldToScreen = (position: CanvasPosition, viewport: RoomViewport): CanvasPosition => ({
	x: viewport.x + position.x * viewport.scale,
	y: viewport.y + position.y * viewport.scale,
});

export const screenToWorld = (position: CanvasPosition, viewport: RoomViewport): CanvasPosition => ({
	x: (position.x - viewport.x) / viewport.scale,
	y: (position.y - viewport.y) / viewport.scale,
});

export const getTileKey = (row: number, column: number) => `${row}:${column}`;

export const getPositionKey = (position: CanvasPosition) => `${position.x}:${position.y}`;

export const getInitialDebugVisibility = () => {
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

export const persistDebugVisibility = (isVisible: boolean) => {
	try {
		window.localStorage.setItem(ROOM_CANVAS_DEBUG_STORAGE_KEY, isVisible ? "1" : "0");
	} catch {}
};

export const getPixiResolution = () => Math.min(window.devicePixelRatio || 1, PIXI_RESOLUTION_CAP);

export const getWorldTile = (position: CanvasPosition, map: RoomMap): TilePosition => ({
	row: Math.floor(position.y / map.tileSize),
	column: Math.floor(position.x / map.tileSize),
});

export const getTileCenterPosition = (map: RoomMap, tile: TilePosition): CanvasPosition => ({
	x: tile.column * map.tileSize + map.tileSize / 2,
	y: tile.row * map.tileSize + map.tileSize / 2,
});

export const getPathKey = (tile: TilePosition) => getTileKey(tile.row, tile.column);

const PATH_DIRECTIONS: TilePosition[] = [
	{ row: -1, column: 0 },
	{ row: 1, column: 0 },
	{ row: 0, column: -1 },
	{ row: 0, column: 1 },
];

type AStarNode = {
	tile: TilePosition;
	g: number;
	h: number;
	f: number;
};

const heapifyUp = (heap: AStarNode[], index: number) => {
	while (index > 0) {
		const parentIndex = ((index - 1) / 2) | 0;
		if (heap[parentIndex]!.f <= heap[index]!.f) break;
		[heap[parentIndex], heap[index]] = [heap[index]!, heap[parentIndex]!];
		index = parentIndex;
	}
};

const heapifyDown = (heap: AStarNode[]) => {
	let index = 0;
	const size = heap.length;
	while (true) {
		const left = 2 * index + 1;
		const right = 2 * index + 2;
		let smallest = index;

		if (left < size && heap[left]!.f < heap[smallest]!.f) smallest = left;
		if (right < size && heap[right]!.f < heap[smallest]!.f) smallest = right;
		if (smallest === index) break;

		[heap[index], heap[smallest]] = [heap[smallest]!, heap[index]!];
		index = smallest;
	}
};

const heapPush = (heap: AStarNode[], node: AStarNode) => {
	heap.push(node);
	heapifyUp(heap, heap.length - 1);
};

const heapPop = (heap: AStarNode[]): AStarNode | null => {
	if (heap.length === 0) return null;
	const top = heap[0]!;
	const last = heap.pop()!;
	if (heap.length > 0) {
		heap[0] = last;
		heapifyDown(heap);
	}
	return top;
};

const manhattanDistance = (a: TilePosition, b: TilePosition) =>
	Math.abs(a.row - b.row) + Math.abs(a.column - b.column);

export const getMovementPath = (map: RoomMap, start: CanvasPosition, target: CanvasPosition) => {
	const startTile = getWorldTile(start, map);
	const targetTile = getWorldTile(target, map);

	if (startTile.row === targetTile.row && startTile.column === targetTile.column) {
		return [target];
	}

	if (!isWalkableTile(map, startTile.row, startTile.column) || !isWalkableTile(map, targetTile.row, targetTile.column)) {
		return [];
	}

	const startKey = getPathKey(startTile);
	const cameFrom = new Map<string, string | null>([[startKey, null]]);
	const gCost = new Map<string, number>([[startKey, 0]]);

	const openSet: AStarNode[] = [];
	heapPush(openSet, {
		tile: startTile,
		g: 0,
		h: manhattanDistance(startTile, targetTile),
		f: manhattanDistance(startTile, targetTile),
	});

	let found = false;

	while (openSet.length > 0) {
		const current = heapPop(openSet);
		if (!current) break;

		if (current.tile.row === targetTile.row && current.tile.column === targetTile.column) {
			found = true;
			break;
		}

		const currentKey = getPathKey(current.tile);

		for (const direction of PATH_DIRECTIONS) {
			const next: TilePosition = {
				row: current.tile.row + direction.row,
				column: current.tile.column + direction.column,
			};
			const nextKey = getPathKey(next);

			if (!isWalkableTile(map, next.row, next.column)) {
				continue;
			}

			const tentativeG = current.g + 1;

			if (tentativeG < (gCost.get(nextKey) ?? Infinity)) {
				cameFrom.set(nextKey, currentKey);
				gCost.set(nextKey, tentativeG);
				const h = manhattanDistance(next, targetTile);
				heapPush(openSet, { tile: next, g: tentativeG, h, f: tentativeG + h });
			}
		}
	}

	const targetKey = getPathKey(targetTile);
	if (!found) {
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

export const getFallbackMemberPosition = (member: RoomMember, index: number, map: RoomMap): CanvasPosition => {
	const walkableTiles = getWalkableTiles(map);
	const tile = walkableTiles[(hashString(member.userId) + index) % walkableTiles.length] ?? { row: 2, column: 3 };
	return {
		x: tile.column * map.tileSize + map.tileSize / 2,
		y: tile.row * map.tileSize + map.tileSize / 2,
	};
};

export const getDirectionFromDelta = (dx: number, dy: number, fallback: CatDirection): CatDirection => {
	if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
		return fallback;
	}

	if (Math.abs(dx) > Math.abs(dy)) {
		return dx > 0 ? "east" : "west";
	}

	return dy > 0 ? "south" : "north";
};

export const moveToward = (current: CanvasPosition, target: CanvasPosition, maxDistance: number): CanvasPosition => {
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

export const getMemberPosition = (member: RoomMember, index: number, map: RoomMap) => {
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
