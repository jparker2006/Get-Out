"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Event } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export type SSEStatus = "connecting" | "open" | "closed" | "error";

export function useSSE(runId: string) {
  const [events, setEvents] = useState<Event[]>([]);
  const [status, setStatus] = useState<SSEStatus>("connecting");
  const lastSeqRef = useRef<number | null>(null);

  useEffect(() => {
    if (!runId) {
      return;
    }

    const lastSeq = lastSeqRef.current;
    const url = new URL(`${API_BASE}/runs/${runId}/events`);
    if (lastSeq !== null) {
      url.searchParams.set("last_seq", String(lastSeq));
    }

    setStatus("connecting");
    const source = new EventSource(url.toString());
    source.onopen = () => setStatus("open");
    source.onerror = () => setStatus("error");
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as Event;
      lastSeqRef.current = event.seq;
      setEvents((current) => {
        if (current.some((item) => item.seq === event.seq)) {
          return current;
        }
        return [...current, event].sort((a, b) => a.seq - b.seq);
      });
      if (event.type === "run_completed") {
        setStatus("closed");
        source.close();
      }
    };

    return () => {
      source.close();
    };
  }, [runId]);

  return useMemo(() => ({ events, status }), [events, status]);
}

export async function postRun(config: object): Promise<{ run_id: string }> {
  const response = await fetch(`${API_BASE}/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config)
  });
  if (!response.ok) {
    throw new Error(`Failed to start run: ${response.status}`);
  }
  return response.json();
}

export async function fetchRuns() {
  const response = await fetch(`${API_BASE}/runs`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to load runs: ${response.status}`);
  }
  return response.json();
}

export async function fetchRun(runId: string) {
  const response = await fetch(`${API_BASE}/runs/${runId}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to load run: ${response.status}`);
  }
  return response.json();
}

