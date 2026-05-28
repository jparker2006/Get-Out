"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Home, LayoutGrid, Maximize2, Radio } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ChatTicker } from "@/components/visual/ChatTicker";
import { PlaybackBar } from "@/components/visual/PlaybackBar";
import { TraceDrawer } from "@/components/visual/TraceDrawer";
import { VisualStage } from "@/components/visual/VisualStage";
import { fetchRun } from "@/lib/sse";
import { useReplayVisualState } from "@/lib/visual/useReplayVisualState";
import { useViewMode } from "@/lib/visual/useViewMode";
import type { Event as RunEvent, PuzzleSpec, SavedRun, WorldState } from "@/lib/types";

export default function ReplayPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const [run, setRun] = useState<SavedRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    fetchRun(runId)
      .then((data) => {
        if (!cancelled) setRun(data as SavedRun);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-xl font-semibold">Replay error</h1>
        <p className="mt-2 text-sm text-rose-700">{error}</p>
        <Link href="/runs" className="mt-4 inline-block text-sm underline">
          Back to runs
        </Link>
      </main>
    );
  }

  if (!run) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-sm text-slate-600">Loading replay…</p>
      </main>
    );
  }

  return <ReplayInner run={run} runId={runId} />;
}

function ReplayInner({ run, runId }: { run: SavedRun; runId: string }) {
  const events = run.events;
  const replay = useReplayVisualState(events);
  const slicedEvents = useMemo(() => events.slice(0, replay.cursor), [events, replay.cursor]);
  const world = useMemo(() => latestWorld(slicedEvents), [slicedEvents]);
  const puzzle = useMemo(() => latestPuzzle(events) ?? run.puzzle ?? null, [events, run.puzzle]);
  const [viewMode, setViewMode] = useViewMode("quad");

  return (
    <main className="grid min-h-screen gap-4 px-4 py-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Replay · {runId}</h1>
          <p className="text-sm text-slate-600">{run.events.length} events recorded</p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/runs/${runId}`}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium"
          >
            <Radio size={15} aria-hidden />
            Live view
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm"
          >
            <Home size={15} aria-hidden />
            Home
          </Link>
          <Link
            href="/runs"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm"
          >
            Runs
          </Link>
        </div>
      </header>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-2">
          <h2 className="text-sm font-semibold">Replay</h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              turn {replay.state.turn} · {replay.cursor}/{replay.total} events
            </span>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === "god" ? "quad" : "god")}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-xs font-medium hover:bg-panel"
              title={viewMode === "god" ? "Switch to 4-panel view" : "Show only the god view, larger"}
              aria-pressed={viewMode === "god"}
            >
              {viewMode === "god" ? (
                <>
                  <LayoutGrid size={13} aria-hidden />
                  All views
                </>
              ) : (
                <>
                  <Maximize2 size={13} aria-hidden />
                  God only
                </>
              )}
            </button>
          </div>
        </div>
        <div
          style={
            viewMode === "god"
              ? { minHeight: "calc(100vh - 240px)" }
              : { aspectRatio: "16 / 9" }
          }
        >
          <VisualStage
            state={replay.state}
            rawWorld={world}
            rawPuzzle={puzzle}
            cue={replay.cue}
            cueSeq={replay.cueSeq}
            instant={replay.instant}
            viewMode={viewMode}
          />
        </div>
      </section>

      <PlaybackBar
        cursor={replay.cursor}
        total={replay.total}
        playing={replay.playing}
        speed={replay.speed}
        turn={replay.state.turn}
        events={events}
        controls={replay.controls}
      />

      <ChatTicker chat={replay.state.chat} />
      <TraceDrawer events={slicedEvents} />
    </main>
  );
}

function latestWorld(events: RunEvent[]): WorldState | null {
  const event = [...events]
    .reverse()
    .find((item) => ["world_update", "runtime_started", "puzzle_solved", "puzzle_failed"].includes(item.type));
  return (event?.payload.world as unknown as WorldState) ?? null;
}

function latestPuzzle(events: RunEvent[]): PuzzleSpec | null {
  const event = [...events].reverse().find((item) => item.type === "puzzle_generated");
  return (event?.payload.puzzle as unknown as PuzzleSpec) ?? null;
}
