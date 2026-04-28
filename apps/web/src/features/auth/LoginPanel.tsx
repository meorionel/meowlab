"use client";

import { motion } from "framer-motion";
import { FormEvent, useState } from "react";
import checkerboardStyles from "../../shared/styles/checkerboard.module.css";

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
				className="game-panel w-full max-w-md rounded-lg p-6 sm:p-8"
			>
				<div className="mb-8 text-center">
					<p className="mb-3 text-2xl text-[#4f7a33]">online study room</p>
					<h1 className="pixel-title text-4xl leading-tight text-[#23411f] sm:text-5xl">meowlab</h1>
				</div>

				<form onSubmit={handleSubmit} className="space-y-5">
					<label className="block">
						<span className="mb-2 block text-2xl text-[#315227]">username</span>
						<input
							value={username}
							onChange={(event) => setUsername(event.target.value)}
							placeholder="alice"
							maxLength={64}
							className="w-full rounded border-3 border-[#23411f] bg-[#fffdf1] px-4 py-3 text-2xl text-[#21351d] outline-none focus:bg-white focus:ring-4 focus:ring-[#ffd166]"
						/>
					</label>

					{error ? <p className="rounded border-2 border-[#9d2f28] bg-[#ffe7df] px-3 py-2 text-xl text-[#9d2f28]">{error}</p> : null}

					<button disabled={isLoading} className="game-button w-full rounded px-5 py-3 text-2xl" type="submit">
						{isLoading ? "entering..." : "enter meowlab"}
					</button>
				</form>
			</motion.div>
		</div>
	);
};
