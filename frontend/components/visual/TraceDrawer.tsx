"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { LiveTrace } from "@/components/LiveTrace";
import type { Event as RunEvent } from "@/lib/types";

interface TraceDrawerProps {
  events: RunEvent[];
  defaultOpen?: boolean;
}

export function TraceDrawer({ events, defaultOpen = false }: TraceDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="panel flex w-full items-center justify-between gap-2 px-4 py-2 text-left"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Trace</span>
          <span className="text-xs text-slate-500">{events.length} events</span>
        </div>
        {open ? (
          <ChevronUp size={16} className="text-slate-500" aria-hidden />
        ) : (
          <ChevronDown size={16} className="text-slate-500" aria-hidden />
        )}
      </button>
      {open ? <LiveTrace events={events} /> : null}
    </div>
  );
}
