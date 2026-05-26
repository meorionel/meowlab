"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";
import { PixelCardMenu } from "@/shared/components/pixel";

import styles from "./PomodoroMenu.module.css";

const PRESETS = [15, 25, 45, 60, 90];

type PomodoroMenuProps = {
	isOpen: boolean;
	isRunning: boolean;
	remainingSeconds: number;
	totalSeconds: number;
	onClose: () => void;
	onStart: (durationMinutes: number) => void;
	onStop: () => void;
};

const formatTime = (seconds: number) => {
	const minutes = Math.floor(seconds / 60);
	const remaining = seconds % 60;
	return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
};

export const PomodoroMenu = ({ isOpen, isRunning, remainingSeconds, totalSeconds, onClose, onStart, onStop }: PomodoroMenuProps) => {
	const [customMinutes, setCustomMinutes] = useState("");

	const handleCustomSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();

		const minutes = Number.parseInt(customMinutes, 10);
		if (Number.isNaN(minutes) || minutes < 1 || minutes > 200) {
			return;
		}

		onStart(minutes);
		setCustomMinutes("");
	};

	const progress = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;

	return (
		<AnimatePresence>
			{isOpen ? (
				<>
					<motion.button
						aria-label="close pomodoro"
						type="button"
						className="fixed inset-0 z-30 cursor-default bg-[#173c4f]/25"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
					/>
					<motion.aside
						initial={{ opacity: 0, scale: 0.92, y: -10 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={{ opacity: 0, scale: 0.92, y: -10 }}
						transition={{ duration: 0.22, ease: "easeOut" }}
						className={styles.menuShell}
					>
						<PixelCardMenu
							className={styles.menuCard}
							contentClassName={styles.menuContent}
							closeButtonClassName={styles.closeButton}
							closeLabel="close pomodoro"
							onClose={onClose}
						>
							<div className="mb-4 pr-12">
								<p className="text-3xl text-[#6f513b]">pomodoro timer</p>
							</div>

							{isRunning ? (
								<div className={styles.runningSection}>
									<div className={styles.countdownDisplay}>
										<p className={styles.countdownTime}>{formatTime(remainingSeconds)}</p>
										<div className={styles.progressTrack}>
											<div className={styles.progressFill} style={{ width: `${progress * 100}%` }} />
										</div>
									</div>
									<button type="button" className={styles.stopButton} onClick={onStop}>
										stop
									</button>
								</div>
							) : (
								<>
									<div className={styles.presetGrid}>
										{PRESETS.map((minutes) => (
											<button
												key={minutes}
												type="button"
												className={styles.presetButton}
												onClick={() => setCustomMinutes(String(minutes))}
											>
												{minutes}m
											</button>
										))}
									</div>

									<form onSubmit={handleCustomSubmit} className={styles.customForm}>
										<label className="block">
											<span className="mb-1 block text-xl text-[#9b764f]">custom (min)</span>
											<input
												value={customMinutes}
												onChange={(event) => {
													const target = event.target as HTMLInputElement;
													const value = target.value.replace(/\D/g, "").slice(0, 3);
													if (value === "" || (Number.parseInt(value, 10) >= 1 && Number.parseInt(value, 10) <= 200)) {
														setCustomMinutes(value);
													}
												}}
												placeholder="1-200"
												inputMode="numeric"
												maxLength={3}
												className={styles.customInput}
											/>
										</label>
										<button
											disabled={!customMinutes || Number.parseInt(customMinutes, 10) < 1 || Number.parseInt(customMinutes, 10) > 200}
											type="submit"
											className={styles.actionButton}
										>
											start
										</button>
									</form>
								</>
							)}
						</PixelCardMenu>
					</motion.aside>
				</>
			) : null}
		</AnimatePresence>
	);
};
