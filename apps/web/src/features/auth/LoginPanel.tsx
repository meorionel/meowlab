"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import { FormEvent, useState } from "react";
import checkerboardStyles from "../../shared/styles/checkerboard.module.css";
import styles from "./LoginPanel.module.css";
import { PixiHorizontalStretchImage } from "./PixiHorizontalStretchImage";
import { PixiNineSliceCard } from "./PixiNineSliceCard";

type LoginPanelProps = {
	error?: string | null;
	isLoading?: boolean;
	onLogin: (username: string) => Promise<void>;
};

export const LoginPanel = ({ error, isLoading = false, onLogin }: LoginPanelProps) => {
	const [username, setUsername] = useState("");

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		await onLogin(username);
	};

	return (
		<div className={`${checkerboardStyles.screen} px-5 py-10`}>
			<motion.div
				initial={{ opacity: 0, y: 16, scale: 0.98 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				transition={{ duration: 0.28, ease: "easeOut" }}
				className={`${styles.loginCard} w-full max-w-md p-6 sm:p-8`}
			>
				<PixiNineSliceCard className={styles.loginCardFrame} />
				<div className={styles.loginCardContent}>
					<div className="mb-8 text-center">
						<h1 className="pixel-title text-4xl leading-tight sm:text-5xl">MeowLab</h1>
					</div>

					<form onSubmit={handleSubmit} className={styles.loginForm}>
						<label className="block">
							<div className={styles.usernameField}>
								<Image className={styles.catIcon} src="/game/cat/cat0.png" width={32} height={32} alt="" aria-hidden="true" />
								<div className={styles.usernameInputShell}>
									<PixiHorizontalStretchImage
										className={styles.usernameInputFrame}
										textureSrc="/game/ui/dialog box.png"
										textureWidth={48}
										textureHeight={48}
										leftWidth={18}
										rightWidth={18}
										stretchColumnX={24}
										minWidth={48}
										minHeight={48}
									/>
									<input
										value={username}
										onChange={(event) => setUsername(event.target.value)}
										placeholder="输入你的名字"
										maxLength={64}
										className={styles.usernameInput}
									/>
								</div>
							</div>
						</label>

						<div className="ml-4">{error ? <p className={styles.loginError}>{error}</p> : null}</div>

						<button disabled={isLoading} className={styles.arrowButton} type="submit" aria-label={isLoading ? "entering meowlab" : "enter meowlab"}>
							<span className={styles.arrowButtonIcon} aria-hidden="true" />
						</button>
					</form>
				</div>
			</motion.div>
		</div>
	);
};
