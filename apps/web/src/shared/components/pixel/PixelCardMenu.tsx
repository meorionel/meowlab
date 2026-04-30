"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./PixelCardMenu.module.css";
import { PixelCard } from "./PixelCard";
import { PixelIconButton } from "./PixelIconButton";

type PixelCardMenuProps = ComponentPropsWithoutRef<"div"> & {
	children: ReactNode;
	closeButtonClassName?: string;
	closeLabel?: string;
	contentClassName?: string;
	onClose: () => void;
};

export const PixelCardMenu = ({
	children,
	className,
	closeButtonClassName,
	closeLabel = "close menu",
	contentClassName,
	onClose,
	...props
}: PixelCardMenuProps) => {
	return (
		<div className={cn(styles.menu, className)} {...props}>
			<PixelCard
				className={styles.card}
				contentClassName={cn(styles.content, contentClassName)}
				frameProps={{
					textureSrc: "/game/ui/card1.png",
					textureWidth: 32,
					textureHeight: 32,
					sourceX: 0,
					leftWidth: 9,
					rightWidth: 9,
					topHeight: 6,
					bottomHeight: 9,
					minWidth: 32,
					minHeight: 32,
				}}
			>
				{children}
			</PixelCard>
			<div className={cn(styles.closeButton, closeButtonClassName)}>
				<PixelIconButton
					type="button"
					onClick={onClose}
					aria-label={closeLabel}
					title={closeLabel}
					spriteName="close.png"
					spritePath="/game/ui/button"
					interaction="scale"
				/>
			</div>
		</div>
	);
};
