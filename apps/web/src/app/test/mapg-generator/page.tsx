"use client";

import { CSSProperties, useMemo, useState } from "react";
import styles from "./page.module.css";

type TerrainTile = string | null;
type MapCell = {
	column: number;
	row: number;
};
type Brush = {
	id: string;
	label: string;
	value: TerrainTile;
	type: "grass" | "water";
};

const DEFAULT_COLUMNS = 8;
const DEFAULT_ROWS = 6;
const MIN_SIZE = 1;
const MAX_SIZE = 32;
const GRASS_COLUMNS = 11;
const GRASS_ROWS = 7;
const WATER_BRUSH: Brush = {
	id: "water",
	label: "null",
	value: null,
	type: "water",
};

const createEmptyTerrain = (rows: number, columns: number): TerrainTile[][] =>
	Array.from({ length: rows }, () => Array.from({ length: columns }, () => null));

const resizeTerrain = (terrain: TerrainTile[][], rows: number, columns: number): TerrainTile[][] =>
	Array.from({ length: rows }, (_, rowIndex) =>
		Array.from({ length: columns }, (_, columnIndex) => terrain[rowIndex]?.[columnIndex] ?? null),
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
				type: "grass" as const,
			};
		}),
	).flat();

const formatTerrain = (terrain: TerrainTile[][]) => JSON.stringify(terrain, null, "\t");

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

const getWaterTileStyle = (): CSSProperties => ({
	backgroundImage: 'url("/game/scene/Water.png")',
	backgroundRepeat: "repeat",
	backgroundSize: "64px 16px",
});

const getTileStyle = (value: TerrainTile): CSSProperties => (value ? getGrassTileStyle(value) : getWaterTileStyle());

export default function MapGeneratorPage() {
	const brushes = useMemo(() => [WATER_BRUSH, ...createGrassBrushes()], []);
	const [columns, setColumns] = useState(DEFAULT_COLUMNS);
	const [rows, setRows] = useState(DEFAULT_ROWS);
	const [terrain, setTerrain] = useState(() => createEmptyTerrain(DEFAULT_ROWS, DEFAULT_COLUMNS));
	const [selectedBrush, setSelectedBrush] = useState<Brush>(WATER_BRUSH);
	const [selectedCell, setSelectedCell] = useState<MapCell | null>(null);
	const [copyStatus, setCopyStatus] = useState("复制数组");

	const output = useMemo(() => formatTerrain(terrain), [terrain]);

	const updateSize = (nextRows: number, nextColumns: number) => {
		const safeRows = clampSize(nextRows);
		const safeColumns = clampSize(nextColumns);

		setRows(safeRows);
		setColumns(safeColumns);
		setTerrain((current) => resizeTerrain(current, safeRows, safeColumns));
		setSelectedCell((current) => {
			if (!current || current.row >= safeRows || current.column >= safeColumns) {
				return null;
			}

			return current;
		});
	};

	const paintCell = (row: number, column: number) => {
		setSelectedCell({ row, column });
		setTerrain((current) =>
			current.map((terrainRow, rowIndex) =>
				rowIndex === row
					? terrainRow.map((value, columnIndex) => (columnIndex === column ? selectedBrush.value : value))
					: terrainRow,
			),
		);
	};

	const copyTerrain = async () => {
		try {
			await navigator.clipboard.writeText(output);
			setCopyStatus("已复制");
			window.setTimeout(() => setCopyStatus("复制数组"), 1200);
		} catch {
			setCopyStatus("复制失败");
			window.setTimeout(() => setCopyStatus("复制数组"), 1600);
		}
	};

	return (
		<main className={styles.page}>
			<section className={styles.shell}>
				<header className={styles.header}>
					<div>
						<h1 className={styles.title}>地图生成器</h1>
						<p className={styles.subtitle}>选择右侧瓦片后点击地图格子，生成可直接使用的 terrain 数组。</p>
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
								<span>画刷</span>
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

										return (
											<button
												aria-label={`第 ${rowIndex + 1} 行第 ${columnIndex + 1} 列，${value ?? "null"}`}
												className={`${styles.mapCell} ${isSelected ? styles.selectedCell : ""}`}
												key={`${rowIndex}-${columnIndex}`}
												style={getTileStyle(value)}
												type="button"
												onClick={() => paintCell(rowIndex, columnIndex)}
											>
												<span>{value ?? "null"}</span>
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
								<p>Water 写入 null</p>
							</div>
							<button className={styles.copyButton} type="button" onClick={copyTerrain}>
								{copyStatus}
							</button>
						</div>

						<div className={styles.brushGrid}>
							{brushes.map((brush) => {
								const isSelected = selectedBrush.id === brush.id;

								return (
									<button
										aria-pressed={isSelected}
										className={`${styles.brushButton} ${isSelected ? styles.selectedBrush : ""}`}
										key={brush.id}
										type="button"
										onClick={() => setSelectedBrush(brush)}
									>
										<span className={styles.brushPreview} style={brush.value ? getGrassTileStyle(brush.value) : getWaterTileStyle()} />
										<span className={styles.brushLabel}>{brush.label}</span>
									</button>
								);
							})}
						</div>

						<label className={styles.outputArea}>
							<span>数组预览</span>
							<textarea readOnly value={output} />
						</label>
					</aside>
				</div>
			</section>
		</main>
	);
}
