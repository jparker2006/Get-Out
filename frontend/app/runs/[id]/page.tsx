"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Clipboard, ClipboardCheck, FileText, Home } from "lucide-react";
import { useState } from "react";
import { AnalystReport } from "@/components/AnalystReport";
import { ChatPanel } from "@/components/ChatPanel";
import { DesignerProgress } from "@/components/DesignerProgress";
import { LiveTrace } from "@/components/LiveTrace";
import { PuzzleView } from "@/components/PuzzleView";
import { fetchRun, useSSE } from "@/lib/sse";
import { formatRunForCopy } from "@/lib/exportRun";
import type { Event as RunEvent, WorldState } from "@/lib/types";

export default function RunPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const { events, status } = useSSE(runId);
  const [showReport, setShowReport] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "error">("idle");
  const reportReady = events.some((event) => event.type === "analyst_report");
  const world = latestWorld(events);
  const terminal = [...events].reverse().find((event) => event.type === "puzzle_solved" || event.type === "puzzle_failed");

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
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,0.85fr)]">
          <PuzzleView events={events} />
          <ChatPanel events={events} />
        </div>
        <LiveTrace events={events} />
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
