"use client";

import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import type { Event as RunEvent } from "@/lib/types";
import { SPEEDS, type ReplayControls, type ReplaySpeed } from "@/lib/visual/useReplayVisualState";

interface PlaybackBarProps {
  cursor: number;
  total: number;
  playing: boolean;
  speed: ReplaySpeed;
  turn: number;
  events: RunEvent[];
  controls: ReplayControls;
}

export function PlaybackBar({
  cursor,
  total,
  playing,
  speed,
  turn,
  events,
  controls,
}: PlaybackBarProps) {
  const atStart = cursor === 0;
  const atEnd = cursor >= total;
  const scrubLabel = scrubTooltip(events, cursor);

  return (
    <div className="panel sticky bottom-2 z-20 flex flex-wrap items-center gap-3 px-3 py-2 shadow-lg md:static md:bottom-auto md:z-auto md:shadow-none">
      <div className="inline-flex items-center gap-0.5 rounded-md border border-line bg-white">
        <PlayButton
          onClick={() => controls.stepTurn(-1)}
          disabled={atStart}
          title="Previous turn"
        >
          <SkipBack size={14} aria-hidden />
        </PlayButton>
        <PlayButton
          onClick={() => controls.stepEvent(-1)}
          disabled={atStart}
          title="Previous event"
        >
          <ChevronLeft size={14} aria-hidden />
        </PlayButton>
        <PlayButton
          onClick={() => controls.toggle()}
          title={playing ? "Pause" : atEnd ? "Replay" : "Play"}
          accent
        >
          {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
        </PlayButton>
        <PlayButton
          onClick={() => controls.stepEvent(1)}
          disabled={atEnd}
          title="Next event"
        >
          <ChevronRight size={14} aria-hidden />
        </PlayButton>
        <PlayButton
          onClick={() => controls.stepTurn(1)}
          disabled={atEnd}
          title="Next turn"
        >
          <SkipForward size={14} aria-hidden />
        </PlayButton>
      </div>

      <input
        type="range"
        min={0}
        max={total}
        value={cursor}
        onChange={(e) => controls.setCursor(Number(e.target.value))}
        className="h-2 flex-1 min-w-32 cursor-pointer accent-ink"
        title={scrubLabel ?? undefined}
        aria-label="Scrub cursor"
      />

      <div className="text-xs tabular-nums text-slate-600">
        turn {turn} · {cursor}/{total}
      </div>

      <div className="inline-flex overflow-hidden rounded-md border border-line">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => controls.setSpeed(s)}
            className={`h-7 px-2 text-xs font-medium ${
              speed === s ? "bg-ink text-white" : "bg-white text-ink hover:bg-panel"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}

function PlayButton({
  children,
  onClick,
  disabled,
  title,
  accent,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title: string;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`flex h-7 w-7 items-center justify-center disabled:opacity-40 ${
        accent ? "bg-ink text-white" : "text-slate-700 hover:bg-panel"
      }`}
    >
      {children}
    </button>
  );
}

function scrubTooltip(events: RunEvent[], cursor: number): string | null {
  if (cursor === 0 || cursor > events.length) return null;
  const event = events[cursor - 1];
  const start = events[0]?.timestamp ?? 0;
  if (!event) return null;
  const seconds = Math.max(0, event.timestamp - start);
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${event.type} · ${m}:${s.toString().padStart(2, "0")}`;
}
