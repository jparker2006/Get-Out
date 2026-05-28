"use client";

import { useEffect, useRef } from "react";
import type { AgentId, VisualChatMessage } from "@/lib/visual/types";

const MAX_VISIBLE = 10;

const AGENT_CHIP: Record<AgentId, string> = {
  p1: "bg-orange-100 text-orange-700",
  p2: "bg-blue-100 text-blue-700",
  p3: "bg-green-100 text-green-700",
};

interface ChatTickerProps {
  chat: VisualChatMessage[];
}

export function ChatTicker({ chat }: ChatTickerProps) {
  const visible = chat.slice(-MAX_VISIBLE);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [visible.length]);

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <h2 className="text-sm font-semibold">Chat</h2>
        <span className="text-xs text-slate-500">last {MAX_VISIBLE}</span>
      </div>
      <div ref={scrollerRef} className="max-h-48 overflow-auto px-3 py-2">
        {visible.length === 0 ? (
          <p className="text-sm text-slate-500">No messages yet.</p>
        ) : (
          <ol className="grid gap-1.5">
            {visible.map((line) => {
              const isDm = !!line.recipient;
              const chipClass = isDm
                ? "bg-violet-100 text-violet-700"
                : AGENT_CHIP[line.sender];
              const tag = isDm ? `${line.sender} → ${line.recipient}` : line.sender;
              return (
                <li key={line.seq} className="text-sm">
                  <span
                    className={`mr-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${chipClass}`}
                  >
                    {tag}
                  </span>
                  <span className="text-slate-700">{line.text}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
