import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./RoomPage.module.css";

type RoomLoadingProps = ComponentPropsWithoutRef<"div"> & {
	fullscreen?: boolean;
};

export const RoomLoading = ({ className, fullscreen = true, ...props }: RoomLoadingProps) => {
	return (
		<div className={cn("flex items-end justify-end p-12", fullscreen ? "min-h-dvh" : "h-full", className)} {...props}>
			<div className="flex items-center gap-2">
				<img src="/game/cat/cat1.png" alt="loadcat" className="size-8" />
				<span className={styles.loadingText}>loading meowlab...</span>
			</div>
		</div>
	);
};
