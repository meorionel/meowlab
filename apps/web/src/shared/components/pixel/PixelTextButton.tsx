"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./PixelTextButton.module.css";
import { PixiNineSliceCard } from "./PixiNineSliceCard";

type PixelTextButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	active?: boolean;
	text: string;
};

export const PixelTextButton = ({ active = false, className, text, type = "button", ...props }: PixelTextButtonProps) => {
	return (
		<button className={cn(styles.button, active && styles.active, className)} type={type} {...props}>
			<PixiNineSliceCard
				className={styles.frame}
				textureSrc="/game/ui/card1.png"
				textureWidth={32}
				textureHeight={32}
				sourceX={active ? 32 : 0}
				leftWidth={6}
				rightWidth={6}
				topHeight={6}
				bottomHeight={6}
				minWidth={32}
				minHeight={32}
			/>
			<span className={styles.text}>{text}</span>
		</button>
	);
};
