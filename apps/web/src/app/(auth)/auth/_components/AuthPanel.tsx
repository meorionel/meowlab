"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import { useState, type ChangeEvent, type FormEvent } from "react";
import type { LoginRequest, RegisterRequest } from "@/shared/api/types";
import checkerboardStyles from "@/shared/styles/checkerboard.module.css";

import styles from "./AuthPanel.module.css";
import { PixiHorizontalStretchImage } from "./PixiHorizontalStretchImage";
import { PixiNineSliceCard } from "./PixiNineSliceCard";

type AuthMode = "login" | "register";

type AuthPanelProps = {
	error?: string | null;
	notice?: string | null;
	isLoading?: boolean;
	mode: AuthMode;
	onModeChange: (mode: AuthMode) => void;
	onLogin: (body: LoginRequest) => Promise<void>;
	onRegister: (body: RegisterRequest) => Promise<boolean>;
};

const emptyLoginValues: LoginRequest = {
	identifier: "",
	password: "",
};

const emptyRegisterValues: RegisterRequest = {
	email: "",
	password: "",
	username: "",
	nickname: "",
};

export const AuthPanel = ({ error, notice, isLoading = false, mode, onModeChange, onLogin, onRegister }: AuthPanelProps) => {
	const [loginValues, setLoginValues] = useState<LoginRequest>(emptyLoginValues);
	const [registerValues, setRegisterValues] = useState<RegisterRequest>(emptyRegisterValues);

	const updateLoginValue = (field: keyof LoginRequest) => (event: ChangeEvent<HTMLInputElement>) => {
		setLoginValues((current) => ({ ...current, [field]: event.target.value }));
	};

	const updateRegisterValue = (field: keyof RegisterRequest) => (event: ChangeEvent<HTMLInputElement>) => {
		setRegisterValues((current) => ({ ...current, [field]: event.target.value }));
	};

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();

		if (mode === "login") {
			await onLogin(loginValues);
			return;
		}

		const didRegister = await onRegister(registerValues);
		if (didRegister) {
			setLoginValues({ identifier: registerValues.email.trim(), password: "" });
			setRegisterValues(emptyRegisterValues);
		}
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

					<div className={styles.modeSwitch} role="tablist" aria-label="登录方式">
						<button
							type="button"
							className={`${styles.modeButton} ${mode === "login" ? styles.modeButtonActive : ""}`}
							onClick={() => onModeChange("login")}
							aria-selected={mode === "login"}
							disabled={isLoading}
							role="tab"
						>
							<PixiNineSliceCard
								className={styles.modeButtonFrame}
								textureSrc="/game/ui/card1.png"
								textureWidth={32}
								textureHeight={32}
								sourceX={mode === "login" ? 32 : 0}
								leftWidth={6}
								rightWidth={6}
								topHeight={6}
								bottomHeight={6}
								minWidth={32}
								minHeight={32}
							/>
							<span className={styles.modeButtonText}>登录</span>
						</button>
						<button
							type="button"
							className={`${styles.modeButton} ${mode === "register" ? styles.modeButtonActive : ""}`}
							onClick={() => onModeChange("register")}
							aria-selected={mode === "register"}
							disabled={isLoading}
							role="tab"
						>
							<PixiNineSliceCard
								className={styles.modeButtonFrame}
								textureSrc="/game/ui/card1.png"
								textureWidth={32}
								textureHeight={32}
								sourceX={mode === "register" ? 32 : 0}
								leftWidth={6}
								rightWidth={6}
								topHeight={6}
								bottomHeight={6}
								minWidth={32}
								minHeight={32}
							/>
							<span className={styles.modeButtonText}>注册</span>
						</button>
					</div>

					<form onSubmit={handleSubmit} className={styles.loginForm}>
						{mode === "login" ? (
							<>
								<PixelInput
									value={loginValues.identifier}
									onChange={updateLoginValue("identifier")}
									placeholder="邮箱或用户名"
									ariaLabel="邮箱或用户名"
									autoComplete="username"
									maxLength={254}
									showCat
									disabled={isLoading}
								/>
								<PixelInput
									value={loginValues.password}
									onChange={updateLoginValue("password")}
									placeholder="密码"
									ariaLabel="密码"
									autoComplete="current-password"
									maxLength={128}
									type="password"
									disabled={isLoading}
								/>
							</>
						) : (
							<>
								<PixelInput
									value={registerValues.email}
									onChange={updateRegisterValue("email")}
									placeholder="邮箱"
									ariaLabel="邮箱"
									autoComplete="email"
									maxLength={254}
									type="email"
									showCat
									disabled={isLoading}
								/>
								<PixelInput
									value={registerValues.username}
									onChange={updateRegisterValue("username")}
									placeholder="用户名"
									ariaLabel="用户名"
									autoComplete="username"
									maxLength={64}
									disabled={isLoading}
								/>
								<PixelInput
									value={registerValues.nickname}
									onChange={updateRegisterValue("nickname")}
									placeholder="小猫名字"
									ariaLabel="小猫名字"
									autoComplete="off"
									maxLength={64}
									disabled={isLoading}
								/>
								<PixelInput
									value={registerValues.password}
									onChange={updateRegisterValue("password")}
									placeholder="密码"
									ariaLabel="密码"
									autoComplete="new-password"
									maxLength={128}
									type="password"
									disabled={isLoading}
								/>
							</>
						)}

						<div className={styles.messageSlot}>
							{notice ? <p className={styles.loginNotice}>{notice}</p> : null}
							{error ? <p className={styles.loginError}>{error}</p> : null}
						</div>

						<button disabled={isLoading} className={styles.arrowButton} type="submit" aria-label={isLoading ? "提交中" : mode === "login" ? "登录" : "注册"}>
							<span className={styles.arrowButtonIcon} aria-hidden="true" />
						</button>
					</form>
				</div>
			</motion.div>
		</div>
	);
};

type PixelInputProps = {
	value: string;
	onChange: (event: ChangeEvent<HTMLInputElement>) => void;
	placeholder: string;
	ariaLabel: string;
	maxLength: number;
	autoComplete: string;
	type?: "email" | "password" | "text";
	showCat?: boolean;
	disabled?: boolean;
};

const PixelInput = ({ value, onChange, placeholder, ariaLabel, maxLength, autoComplete, type = "text", showCat = false, disabled = false }: PixelInputProps) => {
	return (
		<label className="block">
			<div className={styles.authField}>
				{showCat ? (
					<Image className={styles.catIcon} src="/game/cat/cat0.png" width={32} height={32} alt="" aria-hidden="true" />
				) : (
					<span className={styles.fieldSpacer} aria-hidden="true" />
				)}
				<div className={styles.authInputShell}>
					<PixiHorizontalStretchImage
						className={styles.authInputFrame}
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
						value={value}
						onChange={onChange}
						placeholder={placeholder}
						aria-label={ariaLabel}
						maxLength={maxLength}
						type={type}
						autoComplete={autoComplete}
						className={styles.authInput}
						disabled={disabled}
					/>
				</div>
			</div>
		</label>
	);
};
