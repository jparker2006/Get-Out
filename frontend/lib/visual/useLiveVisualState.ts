"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSSE, type SSEStatus } from "@/lib/sse";
import type { Event } from "@/lib/types";
import { cuesFromEvent } from "./animation";
import { EMPTY_STATE, reduce } from "./reducer";
import type { AnimationCue, VisualState } from "./types";

export interface LiveVisualState {
  state: VisualState;
  cue: AnimationCue | null;
  cueSeq: number;
  status: SSEStatus;
  events: Event[];
}

export function useLiveVisualState(runId: string): LiveVisualState {
  const { events, status } = useSSE(runId);
  const state = useMemo(() => reduce(events), [events]);
  const [cue, setCue] = useState<AnimationCue | null>(null);
  const prevCountRef = useRef(0);
  const prevStateRef = useRef<VisualState>(EMPTY_STATE);

  useEffect(() => {
    const count = events.length;
    const advanced = count - prevCountRef.current;
    if (advanced === 1 && count > 0) {
      const cues = cuesFromEvent(events[count - 1], prevStateRef.current);
      setCue(cues[0] ?? null);
    } else if (advanced > 1) {
      setCue(null);
    }
    prevCountRef.current = count;
    prevStateRef.current = state;
  }, [state, events]);

  return {
    state,
    cue,
    cueSeq: events.length,
    status,
    events,
  };
}
