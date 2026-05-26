import type {
	AnimatedCat,
	CanvasPosition,
	CatDirection,
	CatMovementPlan,
	RoomAssets,
	RoomScene,
	RoomViewport,
} from "./RoomCanvas.types";
import {
	CAT_JUMP_DURATION_MS,
	CAT_JUMP_HEIGHT,
	CAT_MOVE_SPEED,
	IDLE_FRAME_MS,
	WALK_FRAME_MS,
} from "./RoomCanvas.types";
import {
	getMovementPath,
	getPositionKey,
	getDirectionFromDelta,
	moveToward,
} from "./roomMapUtils";

export type CatFSMState = "idle" | "walking" | "jumping";

export type CatFSMData = {
	state: CatFSMState;
	direction: CatDirection;
	frameIndex: number;
	frameTimer: number;
	movementPlan: CatMovementPlan | null;
	jumpElapsed: number;
	pomodoroDoubleJump: boolean;
};

export function createCatFSM(): CatFSMData {
	return {
		state: "idle",
		direction: "south",
		frameIndex: 0,
		frameTimer: 0,
		movementPlan: null,
		jumpElapsed: 0,
		pomodoroDoubleJump: false,
	};
}

export function triggerCatJump(fsm: CatFSMData): void {
	if (fsm.state === "jumping") return;
	fsm.state = "jumping";
	fsm.jumpElapsed = 0;
	fsm.frameIndex = 0;
	fsm.frameTimer = 0;
}

// —— 帧动画更新工具 ——

function updateFrame(fsm: CatFSMData, deltaMS: number, frameMS: number): void {
	const cappedDelta = Math.min(deltaMS, 100);
	fsm.frameTimer += cappedDelta;
	if (fsm.frameTimer >= frameMS) {
		fsm.frameTimer -= frameMS;
		fsm.frameIndex = (fsm.frameIndex + 1) % 2;
	}
}

// —— 各状态的 update 函数 ——

function updateIdle(
	cat: AnimatedCat,
	assets: RoomAssets,
	deltaMS: number,
	currentPosition: CanvasPosition,
): CanvasPosition {
	updateFrame(cat.fsm, deltaMS, IDLE_FRAME_MS);
	cat.sprite.texture = assets.catFrames[cat.fsm.direction]["idle"][cat.fsm.frameIndex];
	return currentPosition;
}

function updateWalking(
	cat: AnimatedCat,
	assets: RoomAssets,
	deltaMS: number,
	currentPosition: CanvasPosition,
	maxDistance: number,
	plan: CatMovementPlan,
): CanvasPosition {
	const movementTarget = plan.steps[plan.stepIndex];
	if (!movementTarget) return currentPosition;

	const dx = movementTarget.x - currentPosition.x;
	const dy = movementTarget.y - currentPosition.y;
	cat.fsm.direction = getDirectionFromDelta(dx, dy, cat.fsm.direction);

	updateFrame(cat.fsm, deltaMS, WALK_FRAME_MS);
	cat.sprite.texture = assets.catFrames[cat.fsm.direction]["walk"][cat.fsm.frameIndex];

	const nextPosition = moveToward(currentPosition, movementTarget, maxDistance);
	if (nextPosition.x === movementTarget.x && nextPosition.y === movementTarget.y) {
		plan.stepIndex += 1;
	}
	return nextPosition;
}

function updateJumping(
	cat: AnimatedCat,
	assets: RoomAssets,
	deltaMS: number,
	viewport: RoomViewport,
	currentPosition: CanvasPosition,
): CanvasPosition {
	cat.fsm.jumpElapsed += deltaMS;
	const progress = Math.min(1, cat.fsm.jumpElapsed / CAT_JUMP_DURATION_MS);
	const arc = Math.sin(progress * Math.PI);

	cat.sprite.y = -Math.round(CAT_JUMP_HEIGHT * viewport.scale * arc);
	cat.shadow.alpha = 1 - arc * 0.35;
	cat.shadow.scale.set(1 - arc * 0.22, 1 - arc * 0.14);

	updateFrame(cat.fsm, deltaMS, IDLE_FRAME_MS);
	cat.sprite.texture = assets.catFrames[cat.fsm.direction]["idle"][cat.fsm.frameIndex];

	if (progress >= 1) {
		if (cat.fsm.pomodoroDoubleJump) {
			cat.fsm.pomodoroDoubleJump = false;
			cat.fsm.jumpElapsed = 0;
			return currentPosition;
		}

		// 跳跃完成，重置视觉效果并转换到下一个状态
		cat.sprite.y = 0;
		cat.shadow.alpha = 1;
		cat.shadow.scale.set(1);

		const hasRemainingSteps =
			cat.fsm.movementPlan !== null &&
			cat.fsm.movementPlan.stepIndex < cat.fsm.movementPlan.steps.length;
		cat.fsm.state = hasRemainingSteps ? "walking" : "idle";
		cat.fsm.frameIndex = 0;
		cat.fsm.frameTimer = 0;
	}

	return currentPosition;
}

// —— 主 tick 函数 ——

export function tickCatFSM(
	cat: AnimatedCat,
	scene: RoomScene,
	assets: RoomAssets,
	displayedPosition: CanvasPosition,
	deltaMS: number,
): CanvasPosition {
	const maxDistance = (CAT_MOVE_SPEED * deltaMS) / 1000;

	// 1. 重新计算移动计划（如果目标变化）
	const targetKey = getPositionKey(cat.target);
	if (!cat.fsm.movementPlan || cat.fsm.movementPlan.targetKey !== targetKey) {
		cat.fsm.movementPlan = {
			targetKey,
			steps: getMovementPath(scene.roomMap, displayedPosition, cat.target),
			stepIndex: 0,
		};
	}

	const plan = cat.fsm.movementPlan!;
	const hasSteps = plan.stepIndex < plan.steps.length;

	// 2. 判断期望状态
	let desiredState: CatFSMState;
	if (cat.fsm.state === "jumping") {
		desiredState = "jumping";
	} else if (hasSteps) {
		desiredState = "walking";
	} else {
		desiredState = "idle";
	}

	// 3. 如果状态改变，执行转换
	if (cat.fsm.state !== desiredState) {
		cat.fsm.state = desiredState;
		cat.fsm.frameIndex = 0;
		cat.fsm.frameTimer = 0;
	}

	// 4. 执行当前状态的 update 逻辑
	switch (cat.fsm.state) {
		case "idle":
			return updateIdle(cat, assets, deltaMS, displayedPosition);
		case "walking":
			return updateWalking(cat, assets, deltaMS, displayedPosition, maxDistance, plan);
		case "jumping":
			return updateJumping(cat, assets, deltaMS, scene.viewport, displayedPosition);
	}
}
