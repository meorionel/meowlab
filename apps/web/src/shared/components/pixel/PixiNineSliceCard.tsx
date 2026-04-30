"use client";

import { useEffect, useRef } from "react";

type PixiModule = typeof import("pixi.js");
type PixiApplication = import("pixi.js").Application;
type PixiNineSliceSprite = import("pixi.js").NineSliceSprite;
type PixiTexture = import("pixi.js").Texture;

export type PixiNineSliceCardProps = {
	bottomHeight?: number;
	className?: string;
	leftWidth?: number;
	minHeight?: number;
	minWidth?: number;
	rightWidth?: number;
	sourceScale?: number;
	sourceX?: number;
	sourceY?: number;
	textureHeight?: number;
	textureSrc?: string;
	textureWidth?: number;
	topHeight?: number;
};

const CARD_TEXTURE_SRC = "/game/ui/card0.png";
const CARD_SLICE_SIZE = 32;
const CARD_SOURCE_SCALE = 2;
const getTextureCacheKey = (textureSrc: string, sourceScale: number, sourceX: number, sourceY: number, textureWidth?: number, textureHeight?: number) =>
	JSON.stringify([textureSrc, sourceScale, sourceX, sourceY, textureWidth ?? null, textureHeight ?? null]);

const createTextureFrame = (Pixi: PixiModule, sourceTexture: PixiTexture, sourceX: number, sourceY: number, textureWidth: number | null, textureHeight: number | null) => {
	if (textureWidth === null || textureHeight === null) {
		return sourceTexture;
	}

	return new Pixi.Texture({
		source: sourceTexture.source,
		frame: new Pixi.Rectangle(sourceX, sourceY, textureWidth, textureHeight),
	});
};

const resizeCard = (app: PixiApplication, card: PixiNineSliceSprite, width: number, height: number, minWidth: number, minHeight: number, sourceScale: number) => {
	const nextWidth = Math.max(minWidth, Math.floor(width));
	const nextHeight = Math.max(minHeight, Math.floor(height));

	app.renderer.resize(nextWidth, nextHeight);
	card.width = nextWidth / sourceScale;
	card.height = nextHeight / sourceScale;
	card.scale.set(sourceScale);
};

export const PixiNineSliceCard = ({
	bottomHeight = CARD_SLICE_SIZE,
	className,
	leftWidth = CARD_SLICE_SIZE,
	minHeight = 64,
	minWidth = 64,
	rightWidth = CARD_SLICE_SIZE,
	sourceScale = CARD_SOURCE_SCALE,
	sourceX = 0,
	sourceY = 0,
	textureHeight,
	textureSrc = CARD_TEXTURE_SRC,
	textureWidth,
	topHeight = CARD_SLICE_SIZE,
}: PixiNineSliceCardProps) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const appRef = useRef<PixiApplication | null>(null);
	const cardRef = useRef<PixiNineSliceSprite | null>(null);
	const textureCacheKey = getTextureCacheKey(textureSrc, sourceScale, sourceX, sourceY, textureWidth, textureHeight);

	useEffect(() => {
		let disposed = false;
		let observer: ResizeObserver | null = null;

		const setup = async () => {
			const [effectTextureSrc, effectSourceScale, effectSourceX, effectSourceY, effectTextureWidth, effectTextureHeight] = JSON.parse(textureCacheKey) as [
				string,
				number,
				number,
				number,
				number | null,
				number | null,
			];
			const container = containerRef.current;
			if (!container) {
				return;
			}

			const Pixi: PixiModule = await import("pixi.js");
			if (disposed || !containerRef.current) {
				return;
			}

			const app = new Pixi.Application();
			const sourceTexture = await Pixi.Assets.load<PixiTexture>(effectTextureSrc);
			sourceTexture.source.scaleMode = "nearest";
			const texture = createTextureFrame(Pixi, sourceTexture, effectSourceX, effectSourceY, effectTextureWidth, effectTextureHeight);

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

			const card = new Pixi.NineSliceSprite({
				texture,
				leftWidth,
				topHeight,
				rightWidth,
				bottomHeight,
			});
			resizeCard(app, card, width, height, minWidth, minHeight, effectSourceScale);
			app.stage.addChild(card);

			app.canvas.className = "h-full w-full";
			containerRef.current.appendChild(app.canvas);
			appRef.current = app;
			cardRef.current = card;

			observer = new ResizeObserver(([entry]) => {
				const currentApp = appRef.current;
				const currentCard = cardRef.current;
				if (!currentApp || !currentCard) {
					return;
				}

				const [, currentSourceScale] = JSON.parse(textureCacheKey) as [string, number];
				resizeCard(currentApp, currentCard, entry.contentRect.width, entry.contentRect.height, minWidth, minHeight, currentSourceScale);
			});
			observer.observe(containerRef.current);
		};

		void setup();

		return () => {
			disposed = true;
			observer?.disconnect();
			appRef.current?.destroy(true);
			appRef.current = null;
			cardRef.current = null;
		};
	}, [bottomHeight, leftWidth, minHeight, minWidth, rightWidth, textureCacheKey, topHeight]);

	return <div ref={containerRef} className={className} aria-hidden="true" />;
};
