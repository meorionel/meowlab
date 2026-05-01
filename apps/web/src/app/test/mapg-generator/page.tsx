"use client";

import { CSSProperties, useMemo, useState } from "react";
import styles from "./page.module.css";

type Tile = string | null;
type Layer = "terrain" | "objects";
type MapCell = {
	column: number;
	row: number;
};
type Brush = {
	id: string;
	label: string;
	value: Tile;
	layer: Layer;
	type: "grass" | "water" | "object" | "empty";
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

const createEmptyLayer = (rows: number, columns: number): Tile[][] =>
	Array.from({ length: rows }, () => Array.from({ length: columns }, () => null));

const resizeLayer = (layer: Tile[][], rows: number, columns: number): Tile[][] =>
	Array.from({ length: rows }, (_, rowIndex) =>
		Array.from({ length: columns }, (_, columnIndex) => layer[rowIndex]?.[columnIndex] ?? null),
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

const createObjectBrushes = (): Brush[] =>
	Array.from({ length: OBJECT_ROWS }, (_, row) =>
		Array.from({ length: OBJECT_COLUMNS }, (_, column) => {
			const id = `${row}${column}`;
			return {
				id: `object-${id}`,
				label: id,
				value: id,
				layer: "objects" as const,
				type: "object" as const,
			};
		}),
	).flat();

const formatRoomMap = (terrain: Tile[][], objects: Tile[][]) =>
	`export const ROOM_MAP_DATA = ${JSON.stringify(
		{
			tileSize: ROOM_TILE_SIZE,
			terrain,
			objects,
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

const normalizeLayer = (value: unknown, layerName: string): Tile[][] => {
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

const normalizeImportedMap = (value: unknown) => {
	const terrainSource = Array.isArray(value) ? value : typeof value === "object" && value !== null && "terrain" in value ? value.terrain : null;
	const terrain = normalizeLayer(terrainSource, "terrain");
	const objectsSource = !Array.isArray(value) && typeof value === "object" && value !== null && "objects" in value ? value.objects : null;
	const objects = objectsSource ? resizeLayer(normalizeLayer(objectsSource, "objects"), terrain.length, terrain[0]?.length ?? MIN_SIZE) : createEmptyLayer(terrain.length, terrain[0]?.length ?? MIN_SIZE);

	return {
		terrain,
		objects,
		rows: terrain.length,
		columns: terrain[0]?.length ?? MIN_SIZE,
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
	const objectBrushes = useMemo(() => [EMPTY_OBJECT_BRUSH, ...createObjectBrushes()], []);
	const [columns, setColumns] = useState(DEFAULT_COLUMNS);
	const [rows, setRows] = useState(DEFAULT_ROWS);
	const [terrain, setTerrain] = useState(() => createEmptyLayer(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [objects, setObjects] = useState(() => createEmptyLayer(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [activeLayer, setActiveLayer] = useState<Layer>("terrain");
	const [selectedBrush, setSelectedBrush] = useState<Brush>(WATER_BRUSH);
	const [selectedCell, setSelectedCell] = useState<MapCell | null>(null);
	const [copyStatus, setCopyStatus] = useState("复制 map");
	const [importText, setImportText] = useState("");
	const [importStatus, setImportStatus] = useState("导入数据");

	const activeBrushes = activeLayer === "terrain" ? terrainBrushes : objectBrushes;
	const output = useMemo(() => formatRoomMap(terrain, objects), [objects, terrain]);

	const updateSize = (nextRows: number, nextColumns: number) => {
		const safeRows = clampSize(nextRows);
		const safeColumns = clampSize(nextColumns);

		setRows(safeRows);
		setColumns(safeColumns);
		setTerrain((current) => resizeLayer(current, safeRows, safeColumns));
		setObjects((current) => resizeLayer(current, safeRows, safeColumns));
		setSelectedCell((current) => {
			if (!current || current.row >= safeRows || current.column >= safeColumns) {
				return null;
			}

			return current;
		});
	};

	const paintCell = (row: number, column: number) => {
		setSelectedCell({ row, column });
		const updateCell = (current: Tile[][]) =>
			current.map((currentRow, rowIndex) =>
				rowIndex === row ? currentRow.map((value, columnIndex) => (columnIndex === column ? selectedBrush.value : value)) : currentRow,
			);

		if (activeLayer === "terrain") {
			setTerrain(updateCell);
			return;
		}

		setObjects(updateCell);
	};

	const selectLayer = (layer: Layer) => {
		setActiveLayer(layer);
		setSelectedBrush(layer === "terrain" ? WATER_BRUSH : EMPTY_OBJECT_BRUSH);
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
						<p className={styles.subtitle}>选择图层和瓦片后点击地图格子，生成可直接使用的 RoomMap。</p>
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
								<span>{activeLayer === "terrain" ? "地面" : "物件"}</span>
								<strong>{selectedBrush.label}</strong>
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
										const objectValue = objects[rowIndex]?.[columnIndex] ?? null;

										return (
											<button
												aria-label={`第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列，地面 ${value ?? "null"}，物件 ${objectValue ?? "null"}`}
												className={`${styles.mapCell} ${isSelected ? styles.selectedCell : ""}`}
												key={`${rowIndex}-${columnIndex}`}
												style={getTerrainTileStyle(value)}
												type="button"
												onClick={() => paintCell(rowIndex, columnIndex)}
											>
												{objectValue ? <span className={styles.objectTile} style={getObjectTileStyle(objectValue)} /> : null}
												<span className={styles.terrainLabel}>{value ?? "null"}</span>
												<span className={styles.objectLabel}>{objectValue ?? "null"}</span>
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
								<p>{activeLayer === "terrain" ? "Water 写入 null" : "空物件写入 null"}</p>
							</div>
							<button className={styles.copyButton} type="button" onClick={copyTerrain}>
								{copyStatus}
							</button>
						</div>

						<div className={styles.layerSwitch} aria-label="编辑图层">
							<button className={activeLayer === "terrain" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("terrain")}>
								地面
							</button>
							<button className={activeLayer === "objects" ? styles.activeLayer : ""} type="button" onClick={() => selectLayer("objects")}>
								物件
							</button>
						</div>

						<div className={styles.brushGrid}>
							{activeBrushes.map((brush) => {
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
								placeholder='粘贴 RoomMap、terrain 数组或 room-map.ts 中的数组片段'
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
