import type { RoomMap, RoomMember } from "@/shared/api/types";
import type {
	PixiModule,
	PixiEventTarget,
	AnimatedCat,
	CatAnimationState,
	CatMovementPlan,
	RoomScene,
	RoomAssets,
	CatDirection,
	CatAction,
	CanvasPosition,
	RoomViewport,
} from "./RoomCanvas.types";
import {
	CAT_MOVE_SPEED,
	CAT_JUMP_DURATION_MS,
	CAT_JUMP_HEIGHT,
	WALK_FRAME_MS,
	IDLE_FRAME_MS,
	CAT_LABEL_Y,
    CONDITIONAL_OBJECT_ALPHA,
} from "./RoomCanvas.types";
import {
	getPositionKey,
	getMovementPath,
	getWorldTile,
	getTileKey,
	getDirectionFromDelta,
	moveToward,
	worldToScreen,
	getMemberPosition,
} from "./roomMapUtils";
import { safeDestroyDisplayObject, drawCat } from "./roomScene";

// —— 猫动画状态 ——

export const getInitialCatAnimation = (): CatAnimationState => ({
	direction: "south",
	action: "idle",
	frameIndex: 0,
	frameTimer: 0,
});

// —— 猫定位 ——

export const positionCat = (animatedCat: Pick<AnimatedCat, "body" | "label">, position: CanvasPosition, viewport: RoomViewport) => {
	const screenPosition = worldToScreen(position, viewport);
	animatedCat.body.position.set(screenPosition.x, screenPosition.y);
	animatedCat.body.zIndex = screenPosition.y;
	animatedCat.label.position.set(screenPosition.x, screenPosition.y + CAT_LABEL_Y * viewport.scale);
	animatedCat.label.zIndex = screenPosition.y;
};

// —— 猫跳跃 ——

export const startCatJump = (animatedCat: AnimatedCat) => {
	if (animatedCat.jump) {
		return;
	}

	animatedCat.jump = { elapsedMS: 0 };
};

export const requestCatJump = (animatedCat: AnimatedCat, onJumpCat: () => boolean) => {
	if (!animatedCat.isOwnCat || animatedCat.jump) {
		return;
	}

	startCatJump(animatedCat);
	onJumpCat();
};

export const updateCatJump = (animatedCat: AnimatedCat, deltaMS: number, viewport: RoomViewport) => {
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

// —— 条件遮挡 ——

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

// —— 移动计划 ——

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

// —— 猫销毁 ——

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

// —— 成员同步 ——

export const syncSceneMembers = (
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

// —— 动画循环 ——

export const animateSceneCats = (scene: RoomScene, assets: RoomAssets, displayedPositions: Map<string, CanvasPosition>, deltaMS: number) => {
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
