import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/shared/utils/cn";

import styles from "./RoomPage.module.css";

type RoomLoadingProps = ComponentPropsWithoutRef<"div"> & {
	fullscreen?: boolean;
};

export const RoomLoading = ({ className, fullscreen = true, ...props }: RoomLoadingProps) => {
	return (
		<div className={cn("flex items-center justify-center", fullscreen ? "min-h-dvh" : "h-full", className)} {...props}>
			<span className={styles.loadingText}>loading meowlab...</span>
		</div>
	);
};
