import type { RoomMap, RoomObjectInstance, RoomObjectPart, RoomRenderLayer, RoomMember } from "@/shared/api/types";
import type {
	PixiModule,
	PixiApplication,
	PixiContainer,
	PixiDisplayObject,
	PixiSprite,
	PixiTexture,
	PixiGraphics,
	PixiText,
	RoomAssets,
	RoomSceneLayers,
	RuntimeObjectDefinition,
	ConditionalObjectSprite,
	ConditionalObjectGroup,
	RoomViewport,
	CatDirection,
} from "./RoomCanvas.types";
import {
	GRASS_TILE_SIZE,
	OBJECT_TILE_SIZE,
	CONDITIONAL_OCCLUDING_OBJECT_TILE_IDS,
	CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS,
	TOP_OBJECT_TILE_IDS,
	GROUND_DECO_OBJECT_TILE_IDS,
	CAT_TILE_SIZE,
	CAT_SCALE,
	CAT_ANCHOR_Y,
	CAT_SHADOW_Y,
	PIXEL_FONT_FAMILY,
	CAT_CLICK_HIT_WIDTH,
	CAT_CLICK_HIT_HEIGHT,
	CAT_CLICK_HIT_Y,
	CAT_CURSOR,
	CAT_DIRECTION_ROWS,
} from "./RoomCanvas.types";
import {
	getRoomColumns,
	getTerrainTileId,
	getGroundDecoTileId,
	getTileKey,
} from "./roomMapUtils";

// —— 纹理工具 ——

export const getTileFrame = (id: string, tileSize: number) => {
	const row = Number(id[0]);
	const column = Number.parseInt(id.slice(1), 16);
	return {
		x: column * tileSize,
		y: row * tileSize,
	};
};

export const createTextureFrame = (Pixi: PixiModule, sourceTexture: PixiTexture, x: number, y: number, width: number, height: number) =>
	new Pixi.Texture({
		source: sourceTexture.source,
		frame: new Pixi.Rectangle(x, y, width, height),
	});

export const createTileTexture = (Pixi: PixiModule, sourceTexture: PixiTexture, id: string, tileSize: number) => {
	const frame = getTileFrame(id, tileSize);
	return createTextureFrame(Pixi, sourceTexture, frame.x, frame.y, tileSize, tileSize);
};

export const createCatFrames = (Pixi: PixiModule, sourceTexture: PixiTexture) => {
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

export const createRoomAssets = (Pixi: PixiModule, grassSheet: PixiTexture, waterSheet: PixiTexture, objectSheet: PixiTexture, catSheet: PixiTexture): RoomAssets => ({
	waterBase: waterSheet,
	grassSheet,
	objectSheet,
	grassTiles: new Map(),
	objectTiles: new Map(),
	catFrames: createCatFrames(Pixi, catSheet),
});

export const getGrassTexture = (Pixi: PixiModule, assets: RoomAssets, tileId: string) => {
	const cached = assets.grassTiles.get(tileId);
	if (cached) {
		return cached;
	}

	const texture = createTileTexture(Pixi, assets.grassSheet, tileId, GRASS_TILE_SIZE);
	assets.grassTiles.set(tileId, texture);
	return texture;
};

export const getObjectTexture = (Pixi: PixiModule, assets: RoomAssets, tileId: string) => {
	const cached = assets.objectTiles.get(tileId);
	if (cached) {
		return cached;
	}

	const texture = createTileTexture(Pixi, assets.objectSheet, tileId, OBJECT_TILE_SIZE);
	assets.objectTiles.set(tileId, texture);
	return texture;
};

// —— 资源加载 ——

export const loadTexture = async (Pixi: PixiModule, src: string) => {
	const texture = await Pixi.Assets.load<PixiTexture>(src);
	if (!texture) {
		throw new Error(`Failed to load texture: ${src}`);
	}

	texture.source.scaleMode = "nearest";
	return texture;
};

export const loadPixelFont = async () => {
	if (!("fonts" in document)) {
		return;
	}

	await document.fonts.load(`14px "${PIXEL_FONT_FAMILY}"`);
	await document.fonts.ready;
};

// —— 场景图层 ——

const createLayer = (Pixi: PixiModule, zIndex: number, sortableChildren = false) => {
	const layer = new Pixi.Container();
	layer.zIndex = zIndex;
	layer.sortableChildren = sortableChildren;
	return layer;
};

export const createSceneLayers = (Pixi: PixiModule, app: PixiApplication): RoomSceneLayers => {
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

export const drawTileSprite = (Pixi: PixiModule, layer: PixiContainer, texture: PixiTexture, row: number, column: number, tileSize: number, sourceTileSize: number, viewport: RoomViewport) => {
	const textureScale = (tileSize / sourceTileSize) * viewport.scale;
	const tile = new Pixi.Sprite(texture);
	tile.position.set(viewport.x + column * viewport.tileSize, viewport.y + row * viewport.tileSize);
	tile.scale.set(textureScale);
	layer.addChild(tile);
	return tile;
};

// —— 地形与装饰图层 ——

export const drawTerrainLayer = (Pixi: PixiModule, layer: PixiContainer, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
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

export const drawGroundDecoLayer = (Pixi: PixiModule, layer: PixiContainer, assets: RoomAssets, map: RoomMap, viewport: RoomViewport) => {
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

// —— 对象图层 ——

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

// —— 场景绘制入口 ——

export const drawScene = (Pixi: PixiModule, app: PixiApplication, assets: RoomAssets, width: number, height: number, map: RoomMap, viewport: RoomViewport) => {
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

// —— 猫绘制 ——

export const drawCat = (Pixi: PixiModule, member: RoomMember, texture: PixiTexture, isOwnCat: boolean, viewportScale: number) => {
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

// —— 销毁工具 ——

export const safeDestroyDisplayObject = (child: PixiDisplayObject, options?: { children?: boolean }) => {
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

export const safeDestroyApplication = (app: PixiApplication) => {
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
