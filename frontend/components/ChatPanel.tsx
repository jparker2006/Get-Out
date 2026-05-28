"use client";

import { MessageSquare } from "lucide-react";
import { useState } from "react";
import type { Event as RunEvent } from "@/lib/types";

type ChatTab = "public" | "p1-p2" | "p1-p3" | "p2-p3";

export function ChatPanel({ events }: { events: RunEvent[] }) {
  const [tab, setTab] = useState<ChatTab>("public");
  const lines = chatLines(events, tab);

  return (
    <section className="panel min-h-96 overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Chat</h2>
        <div className="mt-3 inline-flex flex-wrap overflow-hidden rounded-md border border-line">
          {(["public", "p1-p2", "p1-p3", "p2-p3"] as ChatTab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`h-8 px-3 text-xs font-medium ${tab === item ? "bg-ink text-white" : "bg-white text-ink"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="max-h-[34rem] overflow-auto p-4">
        {lines.length === 0 ? (
          <p className="text-sm text-slate-500">No messages yet.</p>
        ) : (
          <ol className="grid gap-3">
            {lines.map((line) => (
              <li key={line.key} className="rounded-md border border-line px-3 py-2 text-sm">
                <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
                  <MessageSquare size={13} aria-hidden />
                  {line.sender}
                </div>
                <p>{line.text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function chatLines(events: RunEvent[], tab: ChatTab) {
  return events.flatMap((event) => {
    if (tab === "public" && event.type === "agent_message_public") {
      return [{ key: String(event.seq), sender: String(event.payload.sender), text: String(event.payload.text) }];
    }
    if (tab === "public" && event.type === "action_result") {
      return [{ key: String(event.seq), sender: "system", text: String(event.payload.message) }];
    }
    if (event.type === "agent_message_dm") {
      const sender = String(event.payload.sender);
      const recipient = String(event.payload.recipient);
      const channel = [sender, recipient].sort().join("-");
      if (channel === tab) {
        return [{ key: String(event.seq), sender: `${sender} -> ${recipient}`, text: String(event.payload.text) }];
      }
    }
    return [];
  });
}

