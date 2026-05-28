"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Event } from "@/lib/types";
import { cuesFromEvent } from "./animation";
import { EMPTY_STATE, reduce } from "./reducer";
import type { AnimationCue, VisualState } from "./types";

const BASE_INTERVAL_MS = 750;
const SPEEDS = [0.5, 1, 2, 4] as const;
export type ReplaySpeed = (typeof SPEEDS)[number];
export { SPEEDS };

type TransitionMode = "animate" | "snap";

export interface ReplayControls {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  stepEvent: (direction?: 1 | -1) => void;
  stepTurn: (direction?: 1 | -1) => void;
  setCursor: (cursor: number) => void;
  setSpeed: (speed: ReplaySpeed) => void;
}

export interface ReplayVisualState {
  state: VisualState;
  cue: AnimationCue | null;
  cueSeq: number;
  cursor: number;
  total: number;
  playing: boolean;
  speed: ReplaySpeed;
  instant: boolean;
  controls: ReplayControls;
}

export function useReplayVisualState(events: Event[]): ReplayVisualState {
  const total = events.length;
  const [cursor, setCursorInternal] = useState(total);
  const [transitionMode, setTransitionMode] = useState<TransitionMode>("snap");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [cue, setCue] = useState<AnimationCue | null>(null);

  const prevCursorRef = useRef(cursor);
  const prevStateRef = useRef<VisualState>(EMPTY_STATE);

  const state = useMemo(() => reduce(events, cursor), [events, cursor]);

  useEffect(() => {
    if (cursor === prevCursorRef.current) return;
    if (transitionMode === "animate" && cursor > 0) {
      const cues = cuesFromEvent(events[cursor - 1], prevStateRef.current);
      setCue(cues[0] ?? null);
    } else {
      setCue(null);
    }
    prevCursorRef.current = cursor;
    prevStateRef.current = state;
  }, [state, cursor, transitionMode, events]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= total) {
      setPlaying(false);
      return;
    }
    const id = setInterval(() => {
      setCursorInternal((c) => {
        if (c >= total) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
      setTransitionMode("animate");
    }, BASE_INTERVAL_MS / speed);
    return () => clearInterval(id);
  }, [playing, speed, total, cursor]);

  const clamp = useCallback((n: number) => Math.max(0, Math.min(total, n)), [total]);

  const play = useCallback(() => {
    if (cursor >= total) setCursorInternal(0);
    setPlaying(true);
  }, [cursor, total]);

  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => setPlaying((p) => !p), []);

  const stepEvent = useCallback(
    (direction: 1 | -1 = 1) => {
      setPlaying(false);
      setTransitionMode(direction === 1 ? "animate" : "snap");
      setCursorInternal((c) => clamp(c + direction));
    },
    [clamp],
  );

  const stepTurn = useCallback(
    (direction: 1 | -1 = 1) => {
      setPlaying(false);
      setTransitionMode("snap");
      setCursorInternal((c) => {
        let next = c + direction;
        while (next > 0 && next < total) {
          const idx = direction === 1 ? next - 1 : next;
          if (events[idx]?.type === "world_update") break;
          next += direction;
        }
        return clamp(next);
      });
    },
    [events, total, clamp],
  );

  const setCursor = useCallback(
    (c: number) => {
      setPlaying(false);
      setTransitionMode("snap");
      setCursorInternal(clamp(c));
    },
    [clamp],
  );

  const controls: ReplayControls = useMemo(
    () => ({ play, pause, toggle, stepEvent, stepTurn, setCursor, setSpeed }),
    [play, pause, toggle, stepEvent, stepTurn, setCursor],
  );

  return {
    state,
    cue,
    cueSeq: cursor,
    cursor,
    total,
    playing,
    speed,
    instant: transitionMode === "snap",
    controls,
  };
}
