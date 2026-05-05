"use client";

import { CSSProperties, useMemo, useState } from "react";
import styles from "./page.module.css";

type Tile = string | null;
type Layer = "terrain" | "groundDeco" | "objects" | "collision";
type ObjectLayer = "groundDeco" | "sort" | "top";
type MapCell = {
	column: number;
	row: number;
};
type Brush = {
	id: string;
	label: string;
	value: Tile;
	layer: Exclude<Layer, "collision">;
	type: "grass" | "water" | "object" | "empty";
};
type ObjectInstance = {
	id: string;
	type: string;
	row: number;
	column: number;
};
type ObjectDefinition = {
	label: string;
	parts: Array<{
		tileId: string;
		layer: ObjectLayer;
		depthRowOffset?: number;
	}>;
	collision?: Array<{
		rowOffset: number;
		columnOffset: number;
	}>;
};

const DEFAULT_COLUMNS = 8;
const DEFAULT_ROWS = 6;
const MIN_SIZE = 1;
const MAX_SIZE = 32;
const ROOM_TILE_SIZE = 32;
const GRASS_COLUMNS = 11;
const GRASS_ROWS = 7;
const OBJECT_COLUMNS = 9;
const OBJECT_ROWS = 5;
const BLOCKING_OBJECT_TILE_IDS = new Set(["10", "11", "12", "13", "14", "17", "18"]);
const TOP_OBJECT_TILE_IDS = new Set(["00", "01", "02", "03", "04", "28", "30", "31", "40", "41", "42", "43"]);
const GROUND_DECO_OBJECT_TILE_IDS = new Set(["05", "06", "07", "08", "26", "27", "35", "37", "44", "45", "46", "47", "48"]);
const WATER_BRUSH: Brush = {
	id: "water",
	label: "null",
	value: null,
	layer: "terrain",
	type: "water",
};
const EMPTY_OBJECT_BRUSH: Brush = {
	id: "object-null",
	label: "null",
	value: null,
	layer: "objects",
	type: "empty",
};
const EMPTY_DECO_BRUSH: Brush = {
	id: "deco-null",
	label: "null",
	value: null,
	layer: "groundDeco",
	type: "empty",
};

const createEmptyLayer = (rows: number, columns: number): Tile[][] =>
	Array.from({ length: rows }, () => Array.from({ length: columns }, () => null));

const createCollisionLayer = (rows: number, columns: number, blocked = true): boolean[][] =>
	Array.from({ length: rows }, () => Array.from({ length: columns }, () => blocked));

const resizeLayer = <T,>(layer: T[][], rows: number, columns: number, fallback: T): T[][] =>
	Array.from({ length: rows }, (_, rowIndex) =>
		Array.from({ length: columns }, (_, columnIndex) => layer[rowIndex]?.[columnIndex] ?? fallback),
	);

const clampSize = (value: number) => Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.trunc(value) || MIN_SIZE));

const createGrassBrushes = (): Brush[] =>
	Array.from({ length: GRASS_ROWS }, (_, row) =>
		Array.from({ length: GRASS_COLUMNS }, (_, column) => {
			const id = `${row}${column.toString(16)}`;
			return {
				id,
				label: id,
				value: id,
				layer: "terrain" as const,
				type: "grass" as const,
			};
		}),
	).flat();

const createObjectBrushes = (layer: "objects" | "groundDeco"): Brush[] =>
	Array.from({ length: OBJECT_ROWS }, (_, row) =>
		Array.from({ length: OBJECT_COLUMNS }, (_, column) => {
			const id = `${row}${column}`;
			return {
				id: `${layer}-${id}`,
				label: id,
				value: id,
				layer,
				type: "object" as const,
			};
		}),
	).flat();

const getObjectType = (tileId: string) => `object_${tileId}`;

const getObjectLayer = (tileId: string): ObjectLayer => {
	if (TOP_OBJECT_TILE_IDS.has(tileId)) {
		return "top";
	}

	if (GROUND_DECO_OBJECT_TILE_IDS.has(tileId)) {
		return "groundDeco";
	}

	return "sort";
};

const createObjectDefinition = (tileId: string): ObjectDefinition => {
	const layer = getObjectLayer(tileId);
	return {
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
};

const createObjectCatalog = (objects: ObjectInstance[]) =>
	objects.reduce<Record<string, ObjectDefinition>>((catalog, object) => {
		const tileId = object.type.replace(/^object_/, "");
		if (!catalog[object.type]) {
			catalog[object.type] = createObjectDefinition(tileId);
		}

		return catalog;
	}, {});

const formatRoomMap = (terrain: Tile[][], groundDeco: Tile[][], collision: boolean[][], objects: ObjectInstance[]) =>
	`export const ROOM_MAP_DATA = ${JSON.stringify(
		{
			tileSize: ROOM_TILE_SIZE,
			rows: terrain.length,
			columns: terrain[0]?.length ?? MIN_SIZE,
			background: { texture: "water" },
			terrain,
			groundDeco,
			collision,
			objects,
			objectCatalog: createObjectCatalog(objects),
		},
		null,
		"\t",
	)} satisfies RoomMap;`;

const extractJsonLikeText = (input: string) => {
	const start = input.search(/[\[{]/);
	if (start < 0) {
		throw new Error("没有找到可导入的数据");
	}

	const text = input.slice(start).replace(/\bas const\b/g, "");
	const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
	if (end < 0) {
		throw new Error("数据不完整");
	}

	return text
		.slice(0, end + 1)
		.replace(/'/g, '"')
		.replace(/,\s*([}\]])/g, "$1");
};

const parseImportText = (input: string): unknown => JSON.parse(extractJsonLikeText(input.trim()));

const normalizeTileLayer = (value: unknown, layerName: string): Tile[][] => {
	if (!Array.isArray(value) || value.length === 0) {
		throw new Error(`${layerName} 必须是二维数组`);
	}

	const rowCount = clampSize(value.length);
	const rowsData = value.slice(0, rowCount);
	const columnCount = clampSize(Math.max(...rowsData.map((row) => (Array.isArray(row) ? row.length : 0))));

	return rowsData.map((row) => {
		if (!Array.isArray(row)) {
			throw new Error(`${layerName} 必须是二维数组`);
		}

		return Array.from({ length: columnCount }, (_, columnIndex) => {
			const tile = row[columnIndex] ?? null;
			if (tile !== null && typeof tile !== "string") {
				throw new Error(`${layerName} 只能包含字符串或 null`);
			}

			return tile;
		});
	});
};

const normalizeCollisionLayer = (value: unknown, rows: number, columns: number): boolean[][] => {
	if (!Array.isArray(value)) {
		throw new Error("collision 必须是二维布尔数组");
	}

	return Array.from({ length: rows }, (_, rowIndex) => {
		const row = value[rowIndex];
		if (!Array.isArray(row)) {
			throw new Error("collision 必须是二维布尔数组");
		}

		return Array.from({ length: columns }, (_, columnIndex) => Boolean(row[columnIndex]));
	});
};

const normalizeObjects = (value: unknown, rows: number, columns: number): ObjectInstance[] => {
	if (!Array.isArray(value)) {
		throw new Error("objects 必须是对象实例数组");
	}

	return value.flatMap((item, index) => {
		if (typeof item !== "object" || item === null) {
			return [];
		}

		const object = item as Partial<ObjectInstance>;
		if (typeof object.type !== "string" || !object.type) {
			return [];
		}

		const row = Math.trunc(Number(object.row));
		const column = Math.trunc(Number(object.column));
		if (row < 0 || row >= rows || column < 0 || column >= columns) {
			return [];
		}

		return [
			{
				id: typeof object.id === "string" && object.id ? object.id : `object-${row}-${column}-${index}`,
				type: object.type,
				row,
				column,
			},
		];
	});
};

const normalizeImportedMap = (value: unknown) => {
	if (typeof value !== "object" || value === null || !("terrain" in value) || !("collision" in value) || !("objects" in value)) {
		throw new Error("请导入新的 RoomMap 结构");
	}

	const imported = value as {
		terrain?: unknown;
		groundDeco?: unknown;
		collision?: unknown;
		objects?: unknown;
	};
	const terrain = normalizeTileLayer(imported.terrain, "terrain");
	const rows = terrain.length;
	const columns = terrain[0]?.length ?? MIN_SIZE;
	const groundDeco = imported.groundDeco ? resizeLayer(normalizeTileLayer(imported.groundDeco, "groundDeco"), rows, columns, null) : createEmptyLayer(rows, columns);
	const collision = normalizeCollisionLayer(imported.collision, rows, columns);
	const objects = normalizeObjects(imported.objects, rows, columns);

	return {
		terrain,
		groundDeco,
		collision,
		objects,
		rows,
		columns,
	};
};

const getTileFrame = (tileId: string) => {
	const row = Number(tileId[0]);
	const column = Number.parseInt(tileId.slice(1), 16);

	return {
		column,
		row,
	};
};

const getGrassTileStyle = (tileId: string): CSSProperties => {
	const frame = getTileFrame(tileId);

	return {
		backgroundImage: 'url("/game/scene/Grass.png")',
		backgroundPosition: `${(frame.column / (GRASS_COLUMNS - 1)) * 100}% ${(frame.row / (GRASS_ROWS - 1)) * 100}%`,
		backgroundRepeat: "no-repeat",
		backgroundSize: `${GRASS_COLUMNS * 100}% ${GRASS_ROWS * 100}%`,
	};
};

const getObjectTileStyle = (tileId: string): CSSProperties => {
	const frame = getTileFrame(tileId);

	return {
		backgroundImage: 'url("/game/scene/Basic_Grass_Biom_things.png")',
		backgroundPosition: `${(frame.column / (OBJECT_COLUMNS - 1)) * 100}% ${(frame.row / (OBJECT_ROWS - 1)) * 100}%`,
		backgroundRepeat: "no-repeat",
		backgroundSize: `${OBJECT_COLUMNS * 100}% ${OBJECT_ROWS * 100}%`,
	};
};

const getWaterTileStyle = (): CSSProperties => ({
	backgroundImage: 'url("/game/scene/Water.png")',
	backgroundRepeat: "repeat",
	backgroundSize: "64px 16px",
});

const getTerrainTileStyle = (value: Tile): CSSProperties => (value ? getGrassTileStyle(value) : getWaterTileStyle());
const getBrushPreviewStyle = (brush: Brush): CSSProperties => {
	if (brush.type === "object" && brush.value) {
		return getObjectTileStyle(brush.value);
	}

	return brush.value ? getGrassTileStyle(brush.value) : getWaterTileStyle();
};

export default function MapGeneratorPage() {
	const terrainBrushes = useMemo(() => [WATER_BRUSH, ...createGrassBrushes()], []);
	const decoBrushes = useMemo(() => [EMPTY_DECO_BRUSH, ...createObjectBrushes("groundDeco")], []);
	const objectBrushes = useMemo(() => [EMPTY_OBJECT_BRUSH, ...createObjectBrushes("objects")], []);
	const [columns, setColumns] = useState(DEFAULT_COLUMNS);
	const [rows, setRows] = useState(DEFAULT_ROWS);
	const [terrain, setTerrain] = useState(() => createEmptyLayer(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [groundDeco, setGroundDeco] = useState(() => createEmptyLayer(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [collision, setCollision] = useState(() => createCollisionLayer(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [objects, setObjects] = useState<ObjectInstance[]>([]);
	const [activeLayer, setActiveLayer] = useState<Layer>("terrain");
	const [selectedBrush, setSelectedBrush] = useState<Brush>(WATER_BRUSH);
	const [selectedCell, setSelectedCell] = useState<MapCell | null>(null);
	const [copyStatus, setCopyStatus] = useState("复制 map");
	const [importText, setImportText] = useState("");
	const [importStatus, setImportStatus] = useState("导入数据");

	const activeBrushes = activeLayer === "terrain" ? terrainBrushes : activeLayer === "groundDeco" ? decoBrushes : objectBrushes;
	const output = useMemo(() => formatRoomMap(terrain, groundDeco, collision, objects), [collision, groundDeco, objects, terrain]);

	const updateSize = (nextRows: number, nextColumns: number) => {
		const safeRows = clampSize(nextRows);
		const safeColumns = clampSize(nextColumns);

		setRows(safeRows);
		setColumns(safeColumns);
		setTerrain((current) => resizeLayer(current, safeRows, safeColumns, null));
		setGroundDeco((current) => resizeLayer(current, safeRows, safeColumns, null));
		setCollision((current) => resizeLayer(current, safeRows, safeColumns, true));
		setObjects((current) => current.filter((object) => object.row < safeRows && object.column < safeColumns));
		setSelectedCell((current) => {
			if (!current || current.row >= safeRows || current.column >= safeColumns) {
				return null;
			}

			return current;
		});
	};

	const updateTileLayer = (setter: (value: (current: Tile[][]) => Tile[][]) => void, row: number, column: number, value: Tile) => {
		setter((current) =>
			current.map((currentRow, rowIndex) =>
				rowIndex === row ? currentRow.map((tile, columnIndex) => (columnIndex === column ? value : tile)) : currentRow,
			),
		);
	};

	const paintCell = (row: number, column: number) => {
		setSelectedCell({ row, column });

		if (activeLayer === "collision") {
			setCollision((current) =>
				current.map((currentRow, rowIndex) =>
					rowIndex === row ? currentRow.map((isBlocked, columnIndex) => (columnIndex === column ? !isBlocked : isBlocked)) : currentRow,
				),
			);
			return;
		}

		if (activeLayer === "terrain") {
			updateTileLayer(setTerrain, row, column, selectedBrush.value);
			setCollision((current) =>
				current.map((currentRow, rowIndex) =>
					rowIndex === row ? currentRow.map((isBlocked, columnIndex) => (columnIndex === column ? selectedBrush.value === null : isBlocked)) : currentRow,
				),
			);
			return;
		}

		if (activeLayer === "groundDeco") {
			updateTileLayer(setGroundDeco, row, column, selectedBrush.value);
			return;
		}

		if (!selectedBrush.value) {
			setObjects((current) => current.filter((object) => object.row !== row || object.column !== column));
			return;
		}

		const type = getObjectType(selectedBrush.value);
		setObjects((current) => [
			...current.filter((object) => object.row !== row || object.column !== column),
			{
				id: `object-${row}-${column}`,
				type,
				row,
				column,
			},
		]);

		if (BLOCKING_OBJECT_TILE_IDS.has(selectedBrush.value)) {
			setCollision((current) =>
				current.map((currentRow, rowIndex) =>
					rowIndex === row ? currentRow.map((isBlocked, columnIndex) => (columnIndex === column ? true : isBlocked)) : currentRow,
				),
			);
		}
	};

	const selectLayer = (layer: Layer) => {
		setActiveLayer(layer);
		if (layer === "terrain") {
			setSelectedBrush(WATER_BRUSH);
		} else if (layer === "groundDeco") {
			setSelectedBrush(EMPTY_DECO_BRUSH);
		} else if (layer === "objects") {
			setSelectedBrush(EMPTY_OBJECT_BRUSH);
		}
	};

	const copyTerrain = async () => {
		try {
			await navigator.clipboard.writeText(output);
			setCopyStatus("已复制");
			window.setTimeout(() => setCopyStatus("复制 map"), 1200);
		} catch {
			setCopyStatus("复制失败");
			window.setTimeout(() => setCopyStatus("复制 map"), 1600);
		}
	};

	const importMap = () => {
		try {
			const imported = normalizeImportedMap(parseImportText(importText));
			setRows(imported.rows);
			setColumns(imported.columns);
			setTerrain(imported.terrain);
			setGroundDeco(imported.groundDeco);
			setCollision(imported.collision);
			setObjects(imported.objects);
			setSelectedCell(null);
			setImportStatus("已导入");
			window.setTimeout(() => setImportStatus("导入数据"), 1200);
		} catch (error) {
			setImportStatus(error instanceof Error ? error.message : "导入失败");
			window.setTimeout(() => setImportStatus("导入数据"), 2200);
		}
	};

	return (
		<main className={styles.page}>
			<section className={styles.shell}>
				<header className={styles.header}>
					<div>
						<h1 className={styles.title}>地图生成器</h1>
						<p className={styles.subtitle}>编辑地形、地面装饰、碰撞和物体实例，输出新的 RoomMap。</p>
					</div>
					<div className={styles.controls} aria-label="地图尺寸">
						<label className={styles.sizeControl}>
							<span>列</span>
							<input
								aria-label="地图列数"
								max={MAX_SIZE}
								min={MIN_SIZE}
								type="number"
								value={columns}
								onChange={(event) => updateSize(rows, Number(event.target.value))}
							/>
						</label>
						<label className={styles.sizeControl}>
							<span>行</span>
							<input
								aria-label="地图行数"
								max={MAX_SIZE}
								min={MIN_SIZE}
								type="number"
								value={rows}
								onChange={(event) => updateSize(Number(event.target.value), columns)}
							/>
						</label>
					</div>
				</header>

				<div className={styles.workspace}>
					<section className={styles.mapPanel} aria-label="地图编辑区">
						<div className={styles.panelHeader}>
							<div>
								<h2>地图</h2>
								<p>
									{columns} x {rows}
								</p>
							</div>
							<div className={styles.selectedInfo}>
								<span>{activeLayer === "collision" ? "碰撞" : activeLayer === "groundDeco" ? "装饰" : activeLayer === "objects" ? "物体" : "地形"}</span>
								<strong>{activeLayer === "collision" ? "toggle" : selectedBrush.label}</strong>
							</div>
						</div>

						<div className={styles.mapViewport}>
							<div
								className={styles.mapGrid}
								style={{
									gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
									width: `min(100%, ${columns * 58}px)`,
								}}
							>
								{terrain.map((terrainRow, rowIndex) =>
									terrainRow.map((value, columnIndex) => {
										const isSelected = selectedCell?.row === rowIndex && selectedCell.column === columnIndex;
										const decoValue = groundDeco[rowIndex]?.[columnIndex] ?? null;
										const object = objects.find((item) => item.row === rowIndex && item.column === columnIndex);
										const objectValue = object?.type.replace(/^object_/, "") ?? null;
										const isBlocked = collision[rowIndex]?.[columnIndex] ?? true;

										return (
											<button
												aria-label={`第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列，地形 ${value ?? "null"}，装饰 ${decoValue ?? "null"}，物体 ${objectValue ?? "null"}，${isBlocked ? "不可走" : "可走"}`}
												className={`${styles.mapCell} ${isSelected ? styles.selectedCell : ""}`}
												key={`${rowIndex}-${columnIndex}`}
												style={{
													...getTerrainTileStyle(value),
													boxShadow: isBlocked ? "inset 0 0 0 4px rgba(255, 48, 48, 0.5)" : undefined,
												}}
												type="button"
												onClick={() => paintCell(rowIndex, columnIndex)}
											>
												{decoValue ? <span className={styles.objectTile} style={getObjectTileStyle(decoValue)} /> : null}
												{objectValue ? <span className={styles.objectTile} style={getObjectTileStyle(objectValue)} /> : null}
												<span className={styles.terrainLabel}>{isBlocked ? "block" : "walk"}</span>
												<span className={styles.objectLabel}>{objectValue ?? decoValue ?? value ?? "null"}</span>
											</button>
										);
									}),
								)}
							</div>
						</div>
					</section>

					<aside className={styles.tilePanel} aria-label="瓦片面板">
						<div className={styles.panelHeader}>
							<div>
								<h2>瓦片</h2>
								<p>{activeLayer === "collision" ? "点击地图格切换可走/不可走" : selectedBrush.value === null ? "当前画笔写入 null" : `当前画笔 ${selectedBrush.value}`}</p>
							</div>
							<button className={styles.copyButton} type="button" onClick={copyTerrain}>
								{copyStatus}
							</button>
						</div>

						<div className={styles.layerSwitch} aria-label="编辑图层">
							<button className={activeLayer === "terrain" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("terrain")}>
								地形
							</button>
							<button className={activeLayer === "groundDeco" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("groundDeco")}>
								装饰
							</button>
							<button className={activeLayer === "collision" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("collision")}>
								碰撞
							</button>
							<button className={activeLayer === "objects" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("objects")}>
								物体
							</button>
						</div>

						<div className={styles.brushGrid}>
							{activeLayer === "collision" ? null : activeBrushes.map((brush) => {
								const isSelected = selectedBrush.id === brush.id;

								return (
									<button
										aria-pressed={isSelected}
										className={`${styles.brushButton} ${isSelected ? styles.selectedBrush : ""}`}
										key={brush.id}
										type="button"
										onClick={() => setSelectedBrush(brush)}
									>
										<span className={styles.brushPreview} style={getBrushPreviewStyle(brush)} />
										<span className={styles.brushLabel}>{brush.label}</span>
									</button>
								);
							})}
						</div>

						<label className={styles.outputArea}>
							<span>数组预览</span>
							<textarea readOnly value={output} />
						</label>

						<label className={styles.importArea}>
							<span>导入数据</span>
							<textarea
								placeholder="粘贴新的 RoomMap 数据"
								value={importText}
								onChange={(event) => setImportText(event.target.value)}
							/>
							<button type="button" onClick={importMap}>
								{importStatus}
							</button>
						</label>
					</aside>
				</div>
			</section>
		</main>
	);
}
