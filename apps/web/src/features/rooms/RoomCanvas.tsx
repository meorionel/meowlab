"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RoomMember, RoomState } from "./types";

type PixiModule = typeof import("pixi.js");
type PixiContainer = import("pixi.js").Container;
type PixiPointerEvent = import("pixi.js").FederatedPointerEvent;
type PixiEventTarget = {
	addEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
	removeEventListener: (type: string, listener: (event: PixiPointerEvent) => void) => void;
};

type CanvasPosition = {
	x: number;
	y: number;
};

type RoomCanvasProps = {
	roomState: RoomState | null;
	currentUserId: string;
	onMoveCat: (x: number, y: number) => void;
};

const SPEED = 0.1;

const hashString = (value: string) =>
	value.split("").reduce((total, char) => {
		return (total * 31 + char.charCodeAt(0)) >>> 0;
	}, 7);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

const getMemberPosition = (member: RoomMember, index: number, width: number, height: number) => {
	if (typeof member.position?.x === "number" && typeof member.position?.y === "number") {
		return {
			x: clamp(member.position.x, 34, Math.max(34, width - 34)),
			y: clamp(member.position.y, 72, Math.max(72, height - 30)),
		};
	}

	const hash = hashString(member.userId);
	return {
		x: 72 + ((hash + index * 97) % Math.max(120, width - 144)),
		y: 116 + ((hash + index * 53) % Math.max(120, height - 170)),
	};
};

const drawPixelCat = (Pixi: PixiModule, member: RoomMember, isOwnCat: boolean) => {
	const cat = new Pixi.Container();
	const graphics = new Pixi.Graphics();
	const bodyColor = isOwnCat ? 0xffc44d : 0xf4a261;
	const darkColor = 0x51351f;
	const blushColor = 0xff8c94;

	graphics.rect(-23, -2, 46, 24).fill(bodyColor);
	graphics.rect(-15, -26, 34, 28).fill(bodyColor);
	graphics.poly([-16, -26, -7, -42, 2, -26]).fill(bodyColor);
	graphics.poly([8, -26, 18, -42, 26, -24]).fill(bodyColor);
	graphics.rect(-8, -16, 5, 5).fill(darkColor);
	graphics.rect(9, -16, 5, 5).fill(darkColor);
	graphics.rect(0, -8, 4, 4).fill(darkColor);
	graphics.rect(-16, -7, 7, 4).fill(blushColor);
	graphics.rect(17, -7, 7, 4).fill(blushColor);
	graphics.rect(-18, 20, 9, 8).fill(darkColor);
	graphics.rect(10, 20, 9, 8).fill(darkColor);
	graphics.rect(22, 0, 10, 7).fill(bodyColor);
	graphics.rect(30, -8, 9, 7).fill(bodyColor);

	const label = new Pixi.Text({
		text: member.username,
		style: {
			fontFamily: "monospace",
			fontSize: 14,
			fontWeight: "700",
			fill: 0x21351d,
			stroke: {
				color: 0xf7ffe8,
				width: 4,
			},
		},
	});
	label.anchor.set(0.5);
	label.y = -54;

	cat.addChild(graphics);
	cat.addChild(label);
	return cat;
};

export const RoomCanvas = ({ roomState, currentUserId, onMoveCat }: RoomCanvasProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<import("pixi.js").Application | null>(null);
	const pixiRef = useRef<PixiModule | null>(null);
	const displayedPositionsRef = useRef(new Map<string, CanvasPosition>());
	const [isReady, setIsReady] = useState(false);
	const [size, setSize] = useState({ width: 900, height: 620 });

	const members = useMemo(() => roomState?.members ?? [], [roomState?.members]);

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}

		const observer = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			setSize({
				width: Math.max(320, Math.floor(width)),
				height: Math.max(420, Math.floor(height)),
			});
		});
		observer.observe(container);

		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		let disposed = false;

		const setup = async () => {
			const Pixi = await import("pixi.js");
			if (disposed || !containerRef.current) {
				return;
			}

			pixiRef.current = Pixi;
			const app = new Pixi.Application();
			const width = Math.max(320, Math.floor(containerRef.current.clientWidth));
			const height = Math.max(420, Math.floor(containerRef.current.clientHeight));
			await app.init({
				antialias: false,
				autoDensity: true,
				backgroundAlpha: 0,
				resolution: window.devicePixelRatio || 1,
				width,
				height,
			});

			if (disposed || !containerRef.current) {
				app.destroy();
				return;
			}

			app.canvas.className = "h-full w-full";
			containerRef.current.appendChild(app.canvas);
			appRef.current = app;
			setIsReady(true);
		};

		void setup();

		return () => {
			disposed = true;
			appRef.current?.destroy(true);
			appRef.current = null;
			pixiRef.current = null;
		};
	}, []);

	useEffect(() => {
		const app = appRef.current;
		const Pixi = pixiRef.current;
		if (!app || !Pixi || !isReady) {
			return;
		}

		app.renderer.resize(size.width, size.height);
		app.stage.removeChildren();
		app.stage.eventMode = "static";
		app.stage.hitArea = app.screen;

		const grass = new Pixi.Graphics();
		grass.rect(0, 0, size.width, size.height).fill(0xa8dc7b);

		for (let x = 0; x < size.width; x += 32) {
			for (let y = 0; y < size.height; y += 32) {
				const color = (x / 32 + y / 32) % 2 === 0 ? 0x9bd66e : 0xb4e485;
				grass.rect(x, y, 32, 32).fill(color);
			}
		}

		const rug = new Pixi.Graphics();
		rug.roundRect(size.width * 0.5 - 150, size.height * 0.5 - 92, 300, 184, 8).fill(0xf7d77a);
		rug.rect(size.width * 0.5 - 130, size.height * 0.5 - 72, 260, 144).fill(0xf2c35a);

		app.stage.addChild(grass);
		app.stage.addChild(rug);

		const activeUserIds = new Set(members.map((member) => member.userId));
		for (const userId of displayedPositionsRef.current.keys()) {
			if (!activeUserIds.has(userId)) {
				displayedPositionsRef.current.delete(userId);
			}
		}

		const animatedCats: Array<{
			userId: string;
			cat: PixiContainer;
			target: CanvasPosition;
		}> = [];

		members.forEach((member, index) => {
			const isOwnCat = member.userId === currentUserId;
			const position = getMemberPosition(member, index, size.width, size.height);
			const cat = drawPixelCat(Pixi, member, isOwnCat);
			const displayedPosition = displayedPositionsRef.current.get(member.userId) ?? position;
			cat.position.set(displayedPosition.x, displayedPosition.y);

			if (isOwnCat) {
				cat.eventMode = "static";
				cat.cursor = "pointer";
			}

			app.stage.addChild(cat);
			animatedCats.push({
				userId: member.userId,
				cat,
				target: position,
			});
		});

		const animateCats = () => {
			animatedCats.forEach(({ userId, cat, target }) => {
				const dx = target.x - cat.x;
				const dy = target.y - cat.y;

				if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) {
					cat.position.set(target.x, target.y);
				} else {
					cat.position.set(lerp(cat.x, target.x, SPEED), lerp(cat.y, target.y, SPEED));
				}

				displayedPositionsRef.current.set(userId, {
					x: cat.x,
					y: cat.y,
				});
			});
		};

		app.ticker.add(animateCats);

		const handlePointerDown = (event: PixiPointerEvent) => {
			const x = clamp(event.global.x, 34, Math.max(34, size.width - 34));
			const y = clamp(event.global.y, 72, Math.max(72, size.height - 30));
			onMoveCat(x, y);
		};

		const stageEvents = app.stage as unknown as PixiEventTarget;
		stageEvents.addEventListener("pointerdown", handlePointerDown);

		return () => {
			app.ticker.remove(animateCats);
			stageEvents.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [currentUserId, isReady, members, onMoveCat, size.height, size.width]);

	return (
		<div className="relative h-full min-h-[420px] overflow-hidden rounded-lg border-4 border-[#23411f] bg-[#a8dc7b] shadow-[0_8px_0_#23411f]">
			<div ref={containerRef} className="absolute inset-0" />
			{members.length === 0 ? (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-3xl text-[#315227]">
					waiting for room_state...
				</div>
			) : null}
		</div>
	);
};
