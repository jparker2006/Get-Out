"use client";

import { useEffect, useMemo, useState } from "react";
import type { PuzzleSpec, WorldState } from "@/lib/types";
import { filterForViewer } from "@/lib/visual/filter";
import type { AnimationCue, VisualState, Viewer } from "@/lib/visual/types";
import { DesigningOverlay } from "./DesigningOverlay";
import { RoomMap, type ActiveBubble } from "./RoomMap";

const VIEWERS: Viewer[] = [
  { mode: "god" },
  { mode: "agent", agentId: "p1" },
  { mode: "agent", agentId: "p2" },
  { mode: "agent", agentId: "p3" },
];

const BUBBLE_LIFETIME_MS = 3500;

export type VisualViewMode = "quad" | "god";

interface VisualStageProps {
  state: VisualState;
  rawWorld: WorldState | null;
  rawPuzzle: PuzzleSpec | null;
  cue: AnimationCue | null;
  cueSeq: number;
  designingHint?: string | null;
  instant?: boolean;
  viewMode?: VisualViewMode;
}

export function VisualStage({
  state,
  rawWorld,
  rawPuzzle,
  cue,
  cueSeq,
  designingHint = null,
  instant = false,
  viewMode = "quad",
}: VisualStageProps) {
  const filtered = useMemo(() => {
    if (!rawWorld || !rawPuzzle) return null;
    return VIEWERS.map((viewer) => filterForViewer(state, viewer, rawWorld, rawPuzzle));
  }, [state, rawWorld, rawPuzzle]);

  const bubbles = useActiveBubbles(cue, cueSeq, instant);
  const [activeTab, setActiveTab] = useState<string>("god");
  const activeIndex = VIEWERS.findIndex((v) => viewerKey(v) === activeTab);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;

  const ready = filtered !== null && state.rooms.length > 0;

  return (
    <div className="relative h-full w-full">
      {ready && filtered ? (
        viewMode === "god" ? (
          <div className="relative h-full w-full bg-panel p-2">
            <div className="relative h-full w-full overflow-hidden rounded-md border border-line bg-white">
              <div className="absolute inset-x-0 top-0 z-10 flex h-7 items-center justify-between border-b border-line bg-white/95 px-2 text-xs font-semibold text-slate-700">
                <span>{viewerLabel(VIEWERS[0])}</span>
              </div>
              <div className="absolute inset-x-0 bottom-0 top-7">
                <RoomMap
                  state={filtered[0]}
                  viewer={VIEWERS[0]}
                  cue={cue}
                  cueSeq={cueSeq}
                  instant={instant}
                  bubbles={bubbles}
                />
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden h-full w-full grid-cols-2 grid-rows-2 gap-2 bg-panel p-2 md:grid">
              {VIEWERS.map((viewer, i) => (
                <div
                  key={viewerKey(viewer)}
                  className="relative overflow-hidden rounded-md border border-line bg-white"
                >
                  <div className="absolute inset-x-0 top-0 z-10 flex h-7 items-center justify-between border-b border-line bg-white/95 px-2 text-xs font-semibold text-slate-700">
                    <span>{viewerLabel(viewer)}</span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 top-7">
                    <RoomMap
                      state={filtered[i]}
                      viewer={viewer}
                      cue={cue}
                      cueSeq={cueSeq}
                      instant={instant}
                      bubbles={bubbles}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex h-full w-full flex-col bg-panel md:hidden">
              <div className="flex border-b border-line bg-white">
                {VIEWERS.map((viewer) => {
                  const key = viewerKey(viewer);
                  const active = key === activeTab;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`flex-1 border-b-2 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "border-ink text-ink"
                          : "border-transparent text-slate-500 hover:text-ink"
                      }`}
                      aria-pressed={active}
                    >
                      {viewerLabel(viewer)}
                    </button>
                  );
                })}
              </div>
              <div className="relative flex-1 overflow-hidden bg-white">
                <RoomMap
                  state={filtered[safeIndex]}
                  viewer={VIEWERS[safeIndex]}
                  cue={cue}
                  cueSeq={cueSeq}
                  instant={instant}
                  bubbles={bubbles}
                />
              </div>
            </div>
          </>
        )
      ) : (
        <div className="h-full w-full bg-panel" />
      )}
      {!ready ? <DesigningOverlay hint={designingHint} /> : null}
    </div>
  );
}

function useActiveBubbles(cue: AnimationCue | null, cueSeq: number, instant: boolean): ActiveBubble[] {
  const [bubbles, setBubbles] = useState<ActiveBubble[]>([]);

  useEffect(() => {
    if (!cue || instant) return;
    if (cue.kind !== "say-public" && cue.kind !== "say-dm") return;
    const id = `bubble-${cueSeq}`;
    const bubble: ActiveBubble = {
      id,
      sender: cue.sender,
      recipient: cue.kind === "say-dm" ? cue.recipient : null,
      text: cue.text,
      variant: cue.kind === "say-dm" ? "dm" : "public",
    };
    setBubbles((curr) => [...curr.filter((b) => b.id !== id), bubble]);
    const timeout = window.setTimeout(() => {
      setBubbles((curr) => curr.filter((b) => b.id !== id));
    }, BUBBLE_LIFETIME_MS);
    return () => window.clearTimeout(timeout);
  }, [cue, cueSeq, instant]);

  return bubbles;
}

function viewerKey(v: Viewer): string {
  return v.mode === "god" ? "god" : v.agentId;
}

function viewerLabel(v: Viewer): string {
  return v.mode === "god" ? "GOD" : v.agentId.toUpperCase();
}
