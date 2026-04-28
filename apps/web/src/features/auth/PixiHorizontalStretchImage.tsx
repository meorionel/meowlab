"use client";

import { useEffect, useRef } from "react";

type PixiModule = typeof import("pixi.js");
type PixiApplication = import("pixi.js").Application;
type PixiContainer = import("pixi.js").Container;
type PixiTexture = import("pixi.js").Texture;

type PixiHorizontalStretchImageProps = {
	className?: string;
	leftWidth: number;
	minHeight?: number;
	minWidth?: number;
	rightWidth: number;
	sourceX?: number;
	sourceY?: number;
	stretchColumnX: number;
	textureHeight: number;
	textureSrc: string;
	textureWidth: number;
};

type StretchParts = {
	root: PixiContainer;
	left: import("pixi.js").Sprite;
	center: import("pixi.js").TilingSprite;
	right: import("pixi.js").Sprite;
};

const createTextureFrame = (Pixi: PixiModule, sourceTexture: PixiTexture, x: number, y: number, width: number, height: number) =>
	new Pixi.Texture({
		source: sourceTexture.source,
		frame: new Pixi.Rectangle(x, y, width, height),
	});

const resizeImage = (
	app: PixiApplication,
	parts: StretchParts,
	width: number,
	height: number,
	minWidth: number,
	minHeight: number,
	textureHeight: number,
) => {
	const nextWidth = Math.max(minWidth, Math.floor(width));
	const nextHeight = Math.max(minHeight, Math.floor(height));
	const scale = nextHeight / textureHeight;
	const leftWidth = parts.left.texture.frame.width * scale;
	const rightWidth = parts.right.texture.frame.width * scale;
	const centerWidth = Math.max(1, nextWidth - leftWidth - rightWidth);

	app.renderer.resize(nextWidth, nextHeight);
	parts.root.scale.set(scale);
	parts.left.position.set(0, 0);
	parts.center.position.set(parts.left.texture.frame.width, 0);
	parts.center.width = centerWidth / scale;
	parts.center.height = textureHeight;
	parts.right.position.set(parts.left.texture.frame.width + centerWidth / scale, 0);
};

export const PixiHorizontalStretchImage = ({
	className,
	leftWidth,
	minHeight = 48,
	minWidth = 48,
	rightWidth,
	sourceX = 0,
	sourceY = 0,
	stretchColumnX,
	textureHeight,
	textureSrc,
	textureWidth,
}: PixiHorizontalStretchImageProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<PixiApplication | null>(null);
	const partsRef = useRef<StretchParts | null>(null);

	useEffect(() => {
		let disposed = false;
		let observer: ResizeObserver | null = null;

		const setup = async () => {
			const container = containerRef.current;
			if (!container) {
				return;
			}

			const Pixi: PixiModule = await import("pixi.js");
			if (disposed || !containerRef.current) {
				return;
			}

			const app = new Pixi.Application();
			const texture = await Pixi.Assets.load<PixiTexture>(textureSrc);
			texture.source.scaleMode = "nearest";

			const width = Math.max(minWidth, Math.floor(container.clientWidth));
			const height = Math.max(minHeight, Math.floor(container.clientHeight));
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

			const leftTexture = createTextureFrame(Pixi, texture, sourceX, sourceY, leftWidth, textureHeight);
			const centerTexture = createTextureFrame(Pixi, texture, sourceX + stretchColumnX, sourceY, 1, textureHeight);
			const rightTexture = createTextureFrame(Pixi, texture, sourceX + textureWidth - rightWidth, sourceY, rightWidth, textureHeight);
			const root = new Pixi.Container();
			const left = new Pixi.Sprite(leftTexture);
			const center = new Pixi.TilingSprite({
				texture: centerTexture,
				width: 1,
				height: textureHeight,
			});
			const right = new Pixi.Sprite(rightTexture);

			root.addChild(left, center, right);
			app.stage.addChild(root);

			const parts = { root, left, center, right };
			resizeImage(app, parts, width, height, minWidth, minHeight, textureHeight);

			app.canvas.className = "h-full w-full";
			containerRef.current.appendChild(app.canvas);
			appRef.current = app;
			partsRef.current = parts;

			observer = new ResizeObserver(([entry]) => {
				const currentApp = appRef.current;
				const currentParts = partsRef.current;
				if (!currentApp || !currentParts) {
					return;
				}

				resizeImage(currentApp, currentParts, entry.contentRect.width, entry.contentRect.height, minWidth, minHeight, textureHeight);
			});
			observer.observe(containerRef.current);
		};

		void setup();

		return () => {
			disposed = true;
			observer?.disconnect();
			appRef.current?.destroy(true);
			appRef.current = null;
			partsRef.current = null;
		};
	}, [leftWidth, minHeight, minWidth, rightWidth, sourceX, sourceY, stretchColumnX, textureHeight, textureSrc, textureWidth]);

	return <div ref={containerRef} className={className} aria-hidden="true" />;
};
