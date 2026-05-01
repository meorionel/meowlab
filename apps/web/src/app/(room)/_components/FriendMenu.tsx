"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";
import type { FriendsResponse } from "@/shared/api/types";
import { PixelCardMenu } from "@/shared/components/pixel";

import styles from "./FriendMenu.module.css";

type FriendMenuProps = {
	currentRoomId: string;
	currentUid: string;
	error?: string | null;
	friendsData: FriendsResponse | null;
	isBusy?: boolean;
	isJoining?: boolean;
	isLoading?: boolean;
	isOpen: boolean;
	onAcceptRequest: (requestId: string) => Promise<void>;
	onAddFriend: (targetUid: string) => Promise<void>;
	onCancelRequest: (requestId: string) => Promise<void>;
	onClose: () => void;
	onDeclineRequest: (requestId: string) => Promise<void>;
	onDeleteFriend: (friendUserId: string) => Promise<void>;
	onJoinFriendRoom: (roomId: string) => Promise<void>;
};

export const FriendMenu = ({
	currentRoomId,
	currentUid,
	error,
	friendsData,
	isBusy = false,
	isJoining = false,
	isLoading = false,
	isOpen,
	onAcceptRequest,
	onAddFriend,
	onCancelRequest,
	onClose,
	onDeclineRequest,
	onDeleteFriend,
	onJoinFriendRoom,
}: FriendMenuProps) => {
	const [targetUid, setTargetUid] = useState("");

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();

		if (targetUid.length !== 9) {
			return;
		}

		await onAddFriend(targetUid);
		setTargetUid("");
	};

	const friends = friendsData?.friends ?? [];
	const incomingRequests = friendsData?.incomingRequests ?? [];
	const outgoingRequests = friendsData?.outgoingRequests ?? [];

	return (
		<AnimatePresence>
			{isOpen ? (
				<>
					<motion.button
						aria-label="close friends"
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
							closeLabel="close friends"
							onClose={onClose}
						>
							<div className="mb-4 flex items-start justify-between gap-3 pr-12">
								<div className="min-w-0">
									<p className="text-xl text-[#9b764f]">player</p>
									<p className="truncate text-3xl text-[#6f513b]">{currentUid}</p>
								</div>
							</div>

							<form onSubmit={handleSubmit} className={styles.addForm}>
								<label className="block">
									<span className="mb-1 block text-xl text-[#9b764f]">friend uid</span>
									<input
										value={targetUid}
										onChange={(event) => setTargetUid(event.target.value.replace(/\D/g, "").slice(0, 9))}
										placeholder="000000000"
										inputMode="numeric"
										maxLength={9}
										className={styles.uidInput}
									/>
								</label>
								<button disabled={isBusy || targetUid.length !== 9} type="submit" className={styles.actionButton}>
									add
								</button>
							</form>

							<div className={styles.scrollArea}>
								<section>
									<h2 className={styles.sectionTitle}>friends</h2>
									{isLoading ? <div className={styles.emptyState}>loading...</div> : null}
									{!isLoading && friends.length > 0 ? (
										<div className={styles.stack}>
											{friends.map((friend) => {
												const friendRoom = friend.room;
												const isCurrentRoom = friendRoom?.isCurrent || friendRoom?.id === currentRoomId;

												return (
													<div key={friend.userId} className={styles.listItem}>
														<div className="min-w-0">
															<p className="truncate text-2xl text-[#6f513b]">{friend.cat.name || friend.uid}</p>
															<p className="truncate text-lg text-[#9b764f]">{friend.uid}</p>
															<p className="truncate text-lg text-[#9b764f]">
																{friendRoom ? `${friendRoom.memberCount}/20 cats` : "no room"}
															</p>
														</div>
														<div className={styles.buttonGroup}>
															{friendRoom ? (
																<button
																	disabled={isBusy || isJoining || isCurrentRoom}
																	type="button"
																	className={styles.smallButton}
																	onClick={() => void onJoinFriendRoom(friendRoom.id)}
																>
																	{isCurrentRoom ? "current" : "join"}
																</button>
															) : null}
															<button
																disabled={isBusy || isJoining}
																type="button"
																className={styles.smallButton}
																onClick={() => void onDeleteFriend(friend.userId)}
															>
																delete
															</button>
														</div>
													</div>
												);
											})}
										</div>
									) : null}
									{!isLoading && friends.length === 0 ? <div className={styles.emptyState}>no friends</div> : null}
								</section>

								<section>
									<h2 className={styles.sectionTitle}>requests</h2>
									{incomingRequests.length > 0 ? (
										<div className={styles.stack}>
											{incomingRequests.map((request) => (
												<div key={request.id} className={styles.listItem}>
													<div className="min-w-0">
														<p className="truncate text-2xl text-[#6f513b]">{request.user.cat.name || request.user.uid}</p>
														<p className="truncate text-lg text-[#9b764f]">{request.user.uid}</p>
													</div>
													<div className={styles.buttonGroup}>
														<button
															disabled={isBusy}
															type="button"
															className={styles.smallButton}
															onClick={() => void onAcceptRequest(request.id)}
														>
															accept
														</button>
														<button
															disabled={isBusy}
															type="button"
															className={styles.smallButton}
															onClick={() => void onDeclineRequest(request.id)}
														>
															decline
														</button>
													</div>
												</div>
											))}
										</div>
									) : null}

									{outgoingRequests.length > 0 ? (
										<div className={styles.stack}>
											{outgoingRequests.map((request) => (
												<div key={request.id} className={styles.listItem}>
													<div className="min-w-0">
														<p className="truncate text-2xl text-[#6f513b]">{request.user.cat.name || request.user.uid}</p>
														<p className="truncate text-lg text-[#9b764f]">{request.user.uid} pending</p>
													</div>
													<button
														disabled={isBusy}
														type="button"
														className={styles.smallButton}
														onClick={() => void onCancelRequest(request.id)}
													>
														cancel
													</button>
												</div>
											))}
										</div>
									) : null}

									{!isLoading && incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
										<div className={styles.emptyState}>no requests</div>
									) : null}
								</section>
							</div>

							{error ? <p className={styles.errorMessage}>{error}</p> : null}
						</PixelCardMenu>
					</motion.aside>
				</>
			) : null}
		</AnimatePresence>
	);
};
