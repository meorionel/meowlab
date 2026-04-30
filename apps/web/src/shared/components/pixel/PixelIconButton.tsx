"use client";

import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./PixelIconButton.module.css";

type PixelIconButtonIcon = {
	frameHeight: number;
	frameWidth: number;
	scale?: number;
	sheetHeight?: number;
	sheetWidth?: number;
	sourceX?: number;
	sourceY?: number;
	spriteName: string;
	spritePath: string;
};

type PixelIconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	activeSourceX?: number;
	activeSourceY?: number;
	frameHeight?: number;
	frameWidth?: number;
	interaction?: "nudge" | "scale";
	icon?: PixelIconButtonIcon;
	scale?: number;
	sheetHeight?: number;
	sheetWidth?: number;
	sourceX?: number;
	sourceY?: number;
	spriteName: string;
	spritePath: string;
};

const joinSpriteSrc = (spritePath: string, spriteName: string) => `${spritePath.replace(/\/$/, "")}/${spriteName.replace(/^\//, "")}`;

export const PixelIconButton = ({
	activeSourceX,
	activeSourceY,
	className,
	frameHeight = 32,
	frameWidth = 32,
	icon,
	interaction = "nudge",
	scale = 2,
	sheetHeight,
	sheetWidth,
	sourceX = 0,
	sourceY = 0,
	spriteName,
	spritePath,
	style,
	type = "button",
	...props
}: PixelIconButtonProps) => {
	const width = frameWidth * scale;
	const height = frameHeight * scale;
	const spriteSrc = joinSpriteSrc(spritePath, spriteName);
	const nextActiveSourceX = activeSourceX ?? sourceX + frameWidth;
	const nextActiveSourceY = activeSourceY ?? sourceY;
	const iconScale = icon?.scale ?? 1;
	const iconStyle = {
		"--pixel-button-active-x": `${nextActiveSourceX * scale * -1}px`,
		"--pixel-button-active-y": `${nextActiveSourceY * scale * -1}px`,
		"--pixel-button-bg-height": `${(sheetHeight ?? Math.max(sourceY + frameHeight, nextActiveSourceY + frameHeight)) * scale}px`,
		"--pixel-button-bg-width": `${(sheetWidth ?? Math.max(sourceX + frameWidth, nextActiveSourceX + frameWidth)) * scale}px`,
		"--pixel-button-height": `${height}px`,
		"--pixel-button-src": `url("${spriteSrc}")`,
		"--pixel-button-width": `${width}px`,
		"--pixel-button-x": `${sourceX * scale * -1}px`,
		"--pixel-button-y": `${sourceY * scale * -1}px`,
		...(icon
			? {
					"--pixel-inner-icon-bg-height": `${icon.sheetHeight ?? (icon.sourceY ?? 0) + icon.frameHeight}px`,
					"--pixel-inner-icon-bg-width": `${icon.sheetWidth ?? (icon.sourceX ?? 0) + icon.frameWidth}px`,
					"--pixel-inner-icon-height": `${icon.frameHeight}px`,
					"--pixel-inner-icon-scale": `${iconScale}`,
					"--pixel-inner-icon-src": `url("${joinSpriteSrc(icon.spritePath, icon.spriteName)}")`,
					"--pixel-inner-icon-width": `${icon.frameWidth}px`,
					"--pixel-inner-icon-x": `${(icon.sourceX ?? 0) * -1}px`,
					"--pixel-inner-icon-y": `${(icon.sourceY ?? 0) * -1}px`,
				}
			: {}),
	} as CSSProperties;

	return (
		<button className={cn(styles.button, styles[interaction], className)} style={{ ...iconStyle, ...style }} type={type} {...props}>
			<span className={styles.buttonSprite} aria-hidden="true" />
			{icon ? <span className={styles.innerIcon} aria-hidden="true" /> : null}
		</button>
	);
};
