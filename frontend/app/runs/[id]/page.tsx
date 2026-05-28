"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Clipboard, ClipboardCheck, FileText, Home, LayoutGrid, Maximize2 } from "lucide-react";
import { useState } from "react";
import { AnalystReport } from "@/components/AnalystReport";
import { DesignerProgress } from "@/components/DesignerProgress";
import { ChatTicker } from "@/components/visual/ChatTicker";
import { TraceDrawer } from "@/components/visual/TraceDrawer";
import { VisualStage } from "@/components/visual/VisualStage";
import { fetchRun } from "@/lib/sse";
import { formatRunForCopy } from "@/lib/exportRun";
import { useLiveVisualState } from "@/lib/visual/useLiveVisualState";
import { useViewMode } from "@/lib/visual/useViewMode";
import type { Event as RunEvent, PuzzleSpec, WorldState } from "@/lib/types";

export default function RunPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const { state: visualState, status, cue, cueSeq, events } = useLiveVisualState(runId);
  const [showReport, setShowReport] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "error">("idle");
  const [viewMode, setViewMode] = useViewMode("quad");
  const reportReady = events.some((event) => event.type === "analyst_report");
  const world = latestWorld(events);
  const puzzle = latestPuzzle(events);
  const designingHint = latestDesignerHint(events);
  const terminal = [...events].reverse().find((event) => event.type === "puzzle_solved" || event.type === "puzzle_failed");
  const liveDotClass = liveDotClassFor(status);

  async function handleCopy() {
    setCopyState("copying");
    try {
      const run = await fetchRun(runId);
      const text = formatRunForCopy(run);
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 1500);
    } catch (err) {
      console.error("copy failed", err);
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  return (
    <main className="grid min-h-screen gap-4 px-4 py-4 lg:grid-rows-[auto_1fr_auto]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Run {runId}</h1>
          <p className="text-sm text-slate-600">SSE {status}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={copyState === "copying"}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium disabled:opacity-60"
            title="Copy full run (config, puzzle, trace, analyst) to clipboard"
          >
            {copyState === "copied" ? (
              <>
                <ClipboardCheck size={15} aria-hidden />
                Copied
              </>
            ) : copyState === "error" ? (
              <>
                <Clipboard size={15} aria-hidden />
                Copy failed
              </>
            ) : (
              <>
                <Clipboard size={15} aria-hidden />
                {copyState === "copying" ? "Copying…" : "Copy run"}
              </>
            )}
          </button>
          <Link className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm" href="/">
            <Home size={15} aria-hidden />
            Home
          </Link>
          <Link className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm" href="/runs">
            Runs
          </Link>
        </div>
      </header>

      <div className="grid gap-4">
        <DesignerProgress events={events} />
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Visual</h2>
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className={`inline-block h-2 w-2 rounded-full ${liveDotClass}`} aria-hidden />
                {status}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">turn {visualState.turn} · {cueSeq} events</span>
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
                ? { minHeight: "calc(100vh - 220px)" }
                : { aspectRatio: "16 / 9" }
            }
          >
            <VisualStage
              state={visualState}
              rawWorld={world}
              rawPuzzle={puzzle}
              cue={cue}
              cueSeq={cueSeq}
              designingHint={designingHint}
              viewMode={viewMode}
            />
          </div>
        </section>
        <ChatTicker chat={visualState.chat} />
        <TraceDrawer events={events} />
        {showReport ? <AnalystReport events={events} /> : null}
      </div>

      <footer className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="text-sm">
          <span className="font-medium">Turn</span> {world?.turn ?? 0}
          <span className="mx-2 text-slate-400">/</span>
          <span>{terminal ? String(terminal.type).replace("puzzle_", "") : world?.solved ? "solved" : "running"}</span>
        </div>
        <button
          type="button"
          disabled={!reportReady}
          onClick={() => setShowReport((current) => !current)}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-ink px-3 text-sm font-medium text-white disabled:opacity-50"
        >
          <FileText size={15} aria-hidden />
          Analyst Report
        </button>
      </footer>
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

function latestDesignerHint(events: RunEvent[]): string | null {
  const event = [...events].reverse().find((item) => item.type === "designer_phase");
  if (!event) return null;
  const phase = typeof event.payload.phase === "string" ? event.payload.phase : null;
  const status = typeof event.payload.status === "string" ? event.payload.status : null;
  if (!phase) return null;
  return status ? `${phase} · ${status}` : phase;
}

function liveDotClassFor(status: string): string {
  if (status === "open") return "bg-emerald-500 animate-pulse";
  if (status === "connecting") return "bg-amber-400 animate-pulse";
  if (status === "error") return "bg-rose-500";
  return "bg-slate-300";
}
