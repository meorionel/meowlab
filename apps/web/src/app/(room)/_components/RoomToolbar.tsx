"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { RoomMember } from "@/shared/api/types";
import { PixelCardMenu, PixelIconButton } from "@/shared/components/pixel";

import styles from "./RoomToolbar.module.css";

type RoomToolbarProps = {
	canLeaveRoom: boolean;
	error?: string | null;
	isOpen: boolean;
	isLeavingRoom?: boolean;
	members: RoomMember[];
	onClose: () => void;
	onLeaveRoom: () => void;
};

export const RoomToolbar = ({
	canLeaveRoom,
	error,
	isOpen,
	isLeavingRoom = false,
	members,
	onClose,
	onLeaveRoom,
}: RoomToolbarProps) => {
	return (
		<AnimatePresence>
			{isOpen ? (
				<>
					<motion.button
						aria-label="close rooms"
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
							closeLabel="close rooms"
							onClose={onClose}
						>
							<div className={styles.memberList}>
								{members.length > 0 ? (
									members.map((member) => (
										<div key={member.userId} className={styles.memberItem}>
											<p className="truncate text-2xl text-[#6f513b]">{member.cat.name || member.uid}</p>
											<p className="truncate text-lg text-[#9b764f]">{member.uid}</p>
										</div>
									))
								) : (
									<div className={styles.emptyState}>no cats</div>
								)}
							</div>

							{canLeaveRoom ? (
								<div className={styles.leaveButton}>
									<PixelIconButton
										type="button"
										onClick={onLeaveRoom}
										disabled={isLeavingRoom}
										aria-label="leave room"
										spriteName="logout.png"
										spritePath="/game/ui/button"
										title="leave room"
										interaction="scale"
									/>
								</div>
							) : null}

							{error ? <p className={styles.errorMessage}>{error}</p> : null}
						</PixelCardMenu>
					</motion.aside>
				</>
			) : null}
		</AnimatePresence>
	);
};
