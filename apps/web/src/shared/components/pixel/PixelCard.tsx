"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./PixelCard.module.css";
import { PixiNineSliceCard, type PixiNineSliceCardProps } from "./PixiNineSliceCard";

type PixelCardProps = ComponentPropsWithoutRef<"div"> & {
	children: ReactNode;
	contentClassName?: string;
	frameClassName?: string;
	frameProps?: Omit<PixiNineSliceCardProps, "className">;
};

export const PixelCard = ({ children, className, contentClassName, frameClassName, frameProps, ...props }: PixelCardProps) => {
	return (
		<div className={cn(styles.card, className)} {...props}>
			<PixiNineSliceCard className={cn(styles.frame, frameClassName)} {...frameProps} />
			<div className={cn(styles.content, contentClassName)}>{children}</div>
		</div>
	);
};
