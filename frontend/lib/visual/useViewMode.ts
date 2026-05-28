"use client";

import { useEffect, useState } from "react";
import type { VisualViewMode } from "@/components/visual/VisualStage";

const STORAGE_KEY = "get-out.visual.viewMode";

export function useViewMode(initial: VisualViewMode = "quad"): [
  VisualViewMode,
  (next: VisualViewMode) => void,
] {
  const [mode, setMode] = useState<VisualViewMode>(initial);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "god" || saved === "quad") setMode(saved);
    } catch {
      // localStorage unavailable; keep default
    }
  }, []);

  const update = (next: VisualViewMode) => {
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage unavailable; in-memory only
    }
  };

  return [mode, update];
}
