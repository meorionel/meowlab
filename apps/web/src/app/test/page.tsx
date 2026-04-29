"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

type PixiModule = typeof import("pixi.js");
type PixiApplication = import("pixi.js").Application;
type PixiContainer = import("pixi.js").Container;
type PixiSprite = import("pixi.js").Sprite;
type PixiTexture = import("pixi.js").Texture;

type Particle = {
	baseSize: number;
	sprite: PixiSprite;
	vx: number;
	vy: number;
	spin: number;
};

type ControlValues = {
	isPaused: boolean;
	particleScale: number;
	speed: number;
};

const INITIAL_PARTICLE_COUNT = 8000;
const MAX_PARTICLE_COUNT = 30000;
const MIN_CANVAS_WIDTH = 320;
const MIN_CANVAS_HEIGHT = 360;

const setParticleSize = (particle: Particle, particleScale: number) => {
	const size = particle.baseSize * particleScale;
	particle.sprite.width = size;
	particle.sprite.height = size;
};

const createParticle = (Pixi: PixiModule, texture: PixiTexture, width: number, height: number, particleScale: number): Particle => {
	const sprite = new Pixi.Sprite(texture);
	const baseSize = 4 + Math.random() * 12;
	const particle = {
		baseSize,
		sprite,
		vx: (Math.random() - 0.5) * 5,
		vy: (Math.random() - 0.5) * 5,
		spin: (Math.random() - 0.5) * 0.08,
	};

	sprite.anchor.set(0.5);
	sprite.x = Math.random() * width;
	sprite.y = Math.random() * height;
	sprite.alpha = 0.55 + Math.random() * 0.45;
	sprite.tint = [0xff6f91, 0xffd166, 0x4ecdc4, 0x7bd88f, 0x8ea7ff][Math.floor(Math.random() * 5)];
	setParticleSize(particle, particleScale);

	return particle;
};

const resetParticles = (particles: Particle[], width: number, height: number) => {
	for (const particle of particles) {
		particle.sprite.x = Math.random() * width;
		particle.sprite.y = Math.random() * height;
		particle.vx = (Math.random() - 0.5) * 5;
		particle.vy = (Math.random() - 0.5) * 5;
		particle.spin = (Math.random() - 0.5) * 0.08;
	}
};

const syncParticleCount = (
	Pixi: PixiModule,
	layer: PixiContainer,
	texture: PixiTexture,
	particles: Particle[],
	targetCount: number,
	width: number,
	height: number,
	particleScale: number,
) => {
	while (particles.length < targetCount) {
		const particle = createParticle(Pixi, texture, width, height, particleScale);
		particles.push(particle);
		layer.addChild(particle.sprite);
	}

	while (particles.length > targetCount) {
		const particle = particles.pop();
		if (!particle) {
			break;
		}

		layer.removeChild(particle.sprite);
		particle.sprite.destroy();
	}

	for (const particle of particles) {
		setParticleSize(particle, particleScale);
	}
};

export default function Test() {
	const [isPaused, setIsPaused] = useState(false);
	const [particleCount, setParticleCount] = useState(INITIAL_PARTICLE_COUNT);
	const [particleScale, setParticleScale] = useState(1);
	const [resetVersion, setResetVersion] = useState(0);
	const [speed, setSpeed] = useState(1);
	const appRef = useRef<PixiApplication | null>(null);
	const canvasHostRef = useRef<HTMLDivElement | null>(null);
	const controlsRef = useRef<ControlValues>({ isPaused: false, particleScale: 1, speed: 1 });
	const fpsRef = useRef<HTMLSpanElement | null>(null);
	const layerRef = useRef<PixiContainer | null>(null);
	const particleCountRef = useRef(INITIAL_PARTICLE_COUNT);
	const particlesRef = useRef<Particle[]>([]);
	const pixiRef = useRef<PixiModule | null>(null);
	const sizeRef = useRef({ width: 960, height: 540 });
	const textureRef = useRef<PixiTexture | null>(null);

	useEffect(() => {
		controlsRef.current.isPaused = isPaused;
		controlsRef.current.speed = speed;
	}, [isPaused, speed]);

	useEffect(() => {
		particleCountRef.current = particleCount;
		const Pixi = pixiRef.current;
		const layer = layerRef.current;
		const texture = textureRef.current;
		if (!Pixi || !layer || !texture) {
			return;
		}

		syncParticleCount(Pixi, layer, texture, particlesRef.current, particleCount, sizeRef.current.width, sizeRef.current.height, particleScale);
	}, [particleCount, particleScale]);

	useEffect(() => {
		controlsRef.current.particleScale = particleScale;
	}, [particleScale]);

	useEffect(() => {
		if (resetVersion === 0) {
			return;
		}

		resetParticles(particlesRef.current, sizeRef.current.width, sizeRef.current.height);
	}, [resetVersion]);

	useEffect(() => {
		let disposed = false;
		let observer: ResizeObserver | null = null;

		const setup = async () => {
			const host = canvasHostRef.current;
			if (!host) {
				return;
			}

			const Pixi = await import("pixi.js");
			if (disposed || !canvasHostRef.current) {
				return;
			}

			const width = Math.max(MIN_CANVAS_WIDTH, Math.floor(host.clientWidth));
			const height = Math.max(MIN_CANVAS_HEIGHT, Math.floor(host.clientHeight));
			sizeRef.current = { width, height };

			const app: PixiApplication = new Pixi.Application();
			await app.init({
				antialias: false,
				autoDensity: true,
				background: "#17212b",
				resolution: window.devicePixelRatio || 1,
				width,
				height,
			});

			if (disposed || !canvasHostRef.current) {
				app.destroy();
				return;
			}

			const layer: PixiContainer = new Pixi.Container();
			const texture = Pixi.Texture.WHITE;
			const particles: Particle[] = [];
			syncParticleCount(Pixi, layer, texture, particles, particleCountRef.current, width, height, controlsRef.current.particleScale);

			app.stage.addChild(layer);
			app.canvas.className = styles.canvas;
			canvasHostRef.current.appendChild(app.canvas);
			appRef.current = app;
			layerRef.current = layer;
			particlesRef.current = particles;
			pixiRef.current = Pixi;
			textureRef.current = texture;

			let elapsed = 0;
			const tick = (ticker: import("pixi.js").Ticker) => {
				const controls = controlsRef.current;
				const bounds = sizeRef.current;
				const delta = ticker.deltaTime * controls.speed;

				if (!controls.isPaused) {
					for (const particle of particlesRef.current) {
						const sprite = particle.sprite;

						sprite.x += particle.vx * delta;
						sprite.y += particle.vy * delta;
						sprite.rotation += particle.spin * delta;

						if (sprite.x < 0 || sprite.x > bounds.width) {
							particle.vx *= -1;
						}

						if (sprite.y < 0 || sprite.y > bounds.height) {
							particle.vy *= -1;
						}
					}
				}

				elapsed += ticker.deltaMS;
				if (elapsed >= 250 && fpsRef.current) {
					fpsRef.current.textContent = Math.round(ticker.FPS).toString();
					elapsed = 0;
				}
			};

			app.ticker.add(tick);

			observer = new ResizeObserver(([entry]) => {
				const nextWidth = Math.max(MIN_CANVAS_WIDTH, Math.floor(entry.contentRect.width));
				const nextHeight = Math.max(MIN_CANVAS_HEIGHT, Math.floor(entry.contentRect.height));
				sizeRef.current = { width: nextWidth, height: nextHeight };
				app.renderer.resize(nextWidth, nextHeight);
			});
			observer.observe(canvasHostRef.current);

			return () => {
				app.ticker.remove(tick);
				app.destroy(true);
				appRef.current = null;
				layerRef.current = null;
				particlesRef.current = [];
				pixiRef.current = null;
				textureRef.current = null;
			};
		};

		let cleanup: (() => void) | undefined;
		void setup().then((teardown) => {
			cleanup = teardown;
		});

		return () => {
			disposed = true;
			observer?.disconnect();
			cleanup?.();
		};
	}, []);

	return (
		<main className={styles.page}>
			<section className={styles.shell}>
				<div className={styles.header}>
					<div>
						<h1 className={styles.title}>Pixi.js 性能测试</h1>
						<p className={styles.subtitle}>{particleCount.toLocaleString()} 个 Sprite 持续运动，用于观察渲染吞吐和 FPS。</p>
					</div>
					<div className={styles.stats} aria-label="Pixi performance stats">
						<span>FPS</span>
						<strong ref={fpsRef}>--</strong>
					</div>
				</div>
				<div className={styles.controls}>
					<label className={styles.control}>
						<span>Sprite 数量</span>
						<strong>{particleCount.toLocaleString()}</strong>
						<input
							type="range"
							min="1000"
							max={MAX_PARTICLE_COUNT}
							step="1000"
							value={particleCount}
							onChange={(event) => setParticleCount(Number(event.target.value))}
						/>
					</label>
					<label className={styles.control}>
						<span>运动速度</span>
						<strong>{speed.toFixed(1)}x</strong>
						<input
							type="range"
							min="0"
							max="3"
							step="0.1"
							value={speed}
							onChange={(event) => setSpeed(Number(event.target.value))}
						/>
					</label>
					<label className={styles.control}>
						<span>Sprite 尺寸</span>
						<strong>{particleScale.toFixed(1)}x</strong>
						<input
							type="range"
							min="0.5"
							max="3"
							step="0.1"
							value={particleScale}
							onChange={(event) => setParticleScale(Number(event.target.value))}
						/>
					</label>
					<div className={styles.actions}>
						<button className={styles.button} type="button" onClick={() => setIsPaused((current) => !current)}>
							{isPaused ? "继续" : "暂停"}
						</button>
						<button className={styles.button} type="button" onClick={() => setResetVersion((current) => current + 1)}>
							重置粒子
						</button>
					</div>
				</div>
				<div ref={canvasHostRef} className={styles.canvasHost} />
			</section>
		</main>
	);
}
