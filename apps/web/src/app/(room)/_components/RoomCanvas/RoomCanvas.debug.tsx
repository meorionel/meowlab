import type { RoomMember, RoomState } from "@/shared/api/types";
import type { RoomCanvasDebugSummary } from "./RoomCanvas.types";

export const createRoomDebugSummary = (roomState: RoomState | null, members: RoomMember[]): RoomCanvasDebugSummary => {
	const map = roomState?.map ?? null;

	return {
		hasRoomState: Boolean(roomState),
		roomId: roomState?.roomId ?? null,
		hasMap: Boolean(map),
		rows: map?.rows ?? null,
		columns: map?.columns ?? null,
		objectCount: map?.objects?.length ?? 0,
		catalogCount: map ? Object.keys(map.objectCatalog ?? {}).length : 0,
		groundDecoCount: map?.groundDeco?.flat().filter(Boolean).length ?? 0,
		blockedCount: map?.collision?.flat().filter(Boolean).length ?? 0,
		memberCount: members.length,
		firstObjects: map?.objects?.slice(0, 6).map((object) => `${object.id}:${object.type}@${object.row},${object.column}`) ?? [],
	};
};

export const RoomCanvasDebugPanel = ({
	summary,
	isReady,
	isVisible,
	size,
}: {
	summary: RoomCanvasDebugSummary;
	isReady: boolean;
	isVisible: boolean;
	size: { width: number; height: number };
}) => {
	if (!isVisible) {
		return null;
	}

	const rows = [
		["ready", String(isReady)],
		["room", summary.roomId ?? "null"],
		["map", summary.hasMap ? `${summary.rows ?? "?"} x ${summary.columns ?? "?"}` : "missing"],
		["members", String(summary.memberCount)],
		["objects", String(summary.objectCount)],
		["catalog", String(summary.catalogCount)],
		["groundDeco", String(summary.groundDecoCount)],
		["blocked", String(summary.blockedCount)],
		["canvas", `${size.width} x ${size.height}`],
	];

	return (
		<div className="pointer-events-none absolute left-3 top-3 z-[9999] w-[min(560px,calc(100%-24px))] overflow-hidden border-2 border-[#23411f] bg-[#f7ffe8]/95 font-mono text-[11px] leading-4 text-[#12311f] shadow-[0_3px_0_#23411f]">
			<div className="flex items-center justify-between gap-3 border-b-2 border-[#23411f] bg-[#ffd166] px-3 py-1.5">
				<strong className="text-xs">RoomCanvas Debug</strong>
				<span>F2 hide</span>
			</div>
			<div className="grid grid-cols-3 gap-px bg-[#23411f]/25 p-px">
				{rows.map(([label, value]) => (
					<div className="min-w-0 bg-[#f7ffe8] px-2 py-1" key={label}>
						<div className="uppercase text-[#45683a]">{label}</div>
						<div className="truncate font-bold">{value}</div>
					</div>
				))}
			</div>
			<div className="border-t-2 border-[#23411f] px-3 py-2">
				<div className="mb-1 uppercase text-[#45683a]">first objects</div>
				<div className="max-h-16 overflow-hidden break-words font-bold">{summary.firstObjects.join(" | ") || "none"}</div>
			</div>
		</div>
	);
};
