import type { RoomMap, RoomMember, RoomObjectInstance, RoomObjectPart, RoomRenderLayer, RoomState } from "@/shared/api/types";

export type PixiModule = typeof import("pixi.js");
export type PixiApplication = import("pixi.js").Application;
export type PixiContainer = import("pixi.js").Container;
export type PixiDisplayObject = import("pixi.js").ContainerChild;
export type PixiGraphics = import("pixi.js").Graphics;
export type PixiSprite = import("pixi.js").Sprite;
export type PixiText = import("pixi.js").Text;
export type PixiTexture = import("pixi.js").Texture;
export type PixiPointerEvent = import("pixi.js").FederatedPointerEvent;
export type PixiEventTarget = {
	addEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
	removeEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
};
export type PixiTicker = {
	remove: (fn: () => void) => void;
};

export type CanvasPosition = {
	x: number;
	y: number;
};
export type TilePosition = {
	row: number;
	column: number;
};

export type RoomViewport = {
	x: number;
	y: number;
	scale: number;
	tileSize: number;
};

export type CatDirection = "south" | "north" | "west" | "east";
export type CatAction = "idle" | "walk";
export type CatAnimationState = {
	direction: CatDirection;
	action: CatAction;
	frameIndex: number;
	frameTimer: number;
};

export type CatMovementPlan = {
	targetKey: string;
	steps: CanvasPosition[];
	stepIndex: number;
};

export type CatJumpState = {
	elapsedMS: number;
};

export type RoomAssets = {
	waterBase: PixiTexture;
	grassSheet: PixiTexture;
	objectSheet: PixiTexture;
	grassTiles: Map<string, PixiTexture>;
	objectTiles: Map<string, PixiTexture>;
	catFrames: Record<CatDirection, Record<CatAction, [PixiTexture, PixiTexture]>>;
};

export type AnimatedCat = {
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

export type ConditionalObjectSprite = {
	sprite: PixiSprite;
	tileId: string;
	row: number;
	column: number;
	baseZIndex: number;
};

export type ConditionalObjectGroup = {
	cells: string[];
	sprites: ConditionalObjectSprite[];
	isOccluded: boolean;
};

export type RoomSceneLayers = {
	background: PixiContainer;
	terrain: PixiContainer;
	groundDeco: PixiContainer;
	sort: PixiContainer;
	top: PixiContainer;
	effects: PixiContainer;
	debug: PixiContainer;
};

export type RuntimeObjectDefinition = {
	parts: RoomObjectPart[];
};

export type RoomScene = {
	roomMap: RoomMap;
	viewport: RoomViewport;
	layers: RoomSceneLayers;
	conditionalObjectGroups: ConditionalObjectGroup[];
	animatedCats: Map<string, AnimatedCat>;
	occlusionTileSignature: string;
};

export type PomodoroTimerDisplayState = {
	remainingSeconds: number;
	totalSeconds: number;
};

export type RoomCanvasProps = {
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

export type RoomCanvasDebugSummary = {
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

// —— 猫移动速度, 单位是"房间世界坐标像素 / 秒". 调大猫会走得更快. ——
export const CAT_MOVE_SPEED = 170;

// —— Grass.png 里每个原始瓦片是 16x16; 房间逻辑尺寸和地图内容由后端 roomState.map 返回. ——
export const GRASS_TILE_SIZE = 16;
export const OBJECT_TILE_SIZE = 16;
export const CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS = [
	["00", "10"],
	["01", "02", "11", "12"],
	["03", "04", "13", "14"],
	["30"],
	["31"],
];
export const CONDITIONAL_OCCLUDING_OBJECT_TILE_IDS = new Set(CONDITIONAL_OCCLUDING_OBJECT_TILE_GROUPS.flat());
export const TOP_OBJECT_TILE_IDS = new Set(["28", "40", "41", "42", "43"]);
export const GROUND_DECO_OBJECT_TILE_IDS = new Set(["05", "06", "07", "08", "26", "27", "35", "37", "44", "45", "46", "47", "48"]);
export const CONDITIONAL_OBJECT_ALPHA = 0.45;

// —— 地图在屏幕上的显示倍率. 想让整个岛屿显示变大/变小, 调这里就行, 不需要同步服务端. ——
// —— 建议用整数保持像素风清晰: 1 更小, 2 当前适中, 3 更大. ——
export const ROOM_DISPLAY_SCALE = 1;

// —— 猫精灵图参数. CAT_TILE_SIZE 是源图每帧尺寸; CAT_SCALE 是画面里的显示倍率. ——
export const CAT_TILE_SIZE = 48;
export const CAT_SCALE = 2.35;

// —— 猫贴图锚点和文字/阴影相对猫脚底的位置. 调这些会影响猫与地面、名字的对齐. ——
export const CAT_ANCHOR_Y = 0.68;
export const CAT_SHADOW_Y = -4;
export const CAT_LABEL_Y = -56;
export const PIXEL_FONT_FAMILY = "BoutiqueBitmap9x9 1.6 R";

// —— 动画换帧间隔, 数值越小动画越快. ——
export const IDLE_FRAME_MS = 420;
export const WALK_FRAME_MS = 180;
export const CAT_JUMP_DURATION_MS = 420;
export const CAT_JUMP_HEIGHT = 24;
export const CAT_CLICK_HIT_WIDTH = 34;
export const CAT_CLICK_HIT_HEIGHT = 40;
export const CAT_CLICK_HIT_Y = -44;
export const CAT_CURSOR = 'url("/game/ui/cursor/Catpaw.png") 0 0, pointer';
export const DEBUG_ROOM_CANVAS_DEFAULT = false;
export const ROOM_CANVAS_DEBUG_STORAGE_KEY = "meowlab:roomCanvasDebug";
export const PIXI_RESOLUTION_CAP = 1;

// —— 猫精灵图每一行对应的朝向. ——
export const CAT_DIRECTION_ROWS: Record<CatDirection, number> = {
	south: 0,
	north: 1,
	west: 2,
	east: 3,
};
