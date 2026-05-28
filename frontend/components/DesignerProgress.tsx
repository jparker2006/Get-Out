"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { Event as RunEvent } from "@/lib/types";

export function DesignerProgress({ events }: { events: RunEvent[] }) {
  const [open, setOpen] = useState(true);
  const generated = events.some((event) => event.type === "puzzle_generated");
  const phases = useMemo(
    () => events.filter((event) => event.type === "designer_phase" || event.type === "designer_message"),
    [events]
  );

  return (
    <section className="panel">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-sm font-semibold">Designer</span>
        <span className="inline-flex items-center gap-2 text-xs text-slate-600">
          {generated ? "puzzle ready" : "working"}
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
        </span>
      </button>
      {open ? (
        <div className="max-h-56 overflow-auto border-t border-line px-4 py-3">
          {phases.length === 0 ? (
            <p className="text-sm text-slate-500">Waiting for designer events.</p>
          ) : (
            <ol className="grid gap-2">
              {phases.map((event) => (
                <li key={event.seq} className="text-sm">
                  <span className="font-medium">
                    {String(event.type === "designer_phase" ? event.payload.phase : event.payload.agent)}
                  </span>{" "}
                  <span className="text-slate-600">
                    {String(event.type === "designer_phase" ? event.payload.status : event.payload.tool ?? "message")}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : null}
    </section>
  );
}
