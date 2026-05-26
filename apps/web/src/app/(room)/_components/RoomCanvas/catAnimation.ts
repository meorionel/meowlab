import type { RoomMember } from "@/shared/api/types";
import type {
	PixiModule,
	PixiEventTarget,
	AnimatedCat,
	RoomScene,
	RoomAssets,
	CanvasPosition,
	RoomViewport,
} from "./RoomCanvas.types";
import {
	CAT_LABEL_Y,
	CONDITIONAL_OBJECT_ALPHA,
} from "./RoomCanvas.types";
import {
	getPositionKey,
	getWorldTile,
	getTileKey,
	worldToScreen,
	getMemberPosition,
} from "./roomMapUtils";
import { safeDestroyDisplayObject, drawCat } from "./roomScene";
import { createCatFSM, triggerCatJump, tickCatFSM } from "./CatFSM";

// —— 猫定位 ——

export const positionCat = (animatedCat: Pick<AnimatedCat, "body" | "label">, position: CanvasPosition, viewport: RoomViewport) => {
	const screenPosition = worldToScreen(position, viewport);
	animatedCat.body.position.set(screenPosition.x, screenPosition.y);
	animatedCat.body.zIndex = screenPosition.y;
	animatedCat.label.position.set(screenPosition.x, screenPosition.y + CAT_LABEL_Y * viewport.scale);
	animatedCat.label.zIndex = screenPosition.y;
};

// —— 猫跳跃 ——

export const requestCatJump = (animatedCat: AnimatedCat, onJumpCat: () => boolean) => {
	if (!animatedCat.isOwnCat || animatedCat.fsm.state === "jumping") {
		return;
	}

	triggerCatJump(animatedCat.fsm);
	onJumpCat();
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
) => {
	const activeUserIds = new Set(members.map((member) => member.userId));
	for (const [userId, animatedCat] of scene.animatedCats) {
		if (!activeUserIds.has(userId)) {
			destroyAnimatedCat(scene, animatedCat);
			scene.animatedCats.delete(userId);
			displayedPositions.delete(userId);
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

		if (!animatedCat) {
			const fsm = createCatFSM();
			const { body, shadow, sprite, label } = drawCat(
				Pixi,
				member,
				assets.catFrames[fsm.direction]["idle"][fsm.frameIndex],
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
				fsm,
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
			animatedCat.fsm.movementPlan = null;
		}
		animatedCat.target = target;
		const nextLabel = member.cat.name || member.uid;
		if (animatedCat.label.text !== nextLabel) {
			animatedCat.label.text = nextLabel;
		}
	});

	updateConditionalObjectOcclusion(scene, displayedPositions);
};

// —— 动画循环 ——

export const animateSceneCats = (scene: RoomScene, assets: RoomAssets, displayedPositions: Map<string, CanvasPosition>, deltaMS: number) => {
	scene.animatedCats.forEach((animatedCat) => {
		try {
			const displayedPosition = displayedPositions.get(animatedCat.userId) ?? animatedCat.target;
			const nextPosition = tickCatFSM(animatedCat, scene, assets, displayedPosition, deltaMS);
			positionCat(animatedCat, nextPosition, scene.viewport);
			displayedPositions.set(animatedCat.userId, nextPosition);
		} catch {
			// Ignore errors during animation (e.g. Pixi internal state during HMR)
		}
	});
	updateConditionalObjectOcclusion(scene, displayedPositions);
};
