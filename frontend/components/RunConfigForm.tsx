"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { postRun } from "@/lib/sse";

export function RunConfigForm() {
  const router = useRouter();
  const [turnCap, setTurnCap] = useState(60);
  const [themeHint, setThemeHint] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await postRun({
        num_players: 3,
        turn_cap: turnCap,
        complexity: "small",
        theme_hint: themeHint || null,
        model: model || null
      });
      router.push(`/runs/${result.run_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start run");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel grid max-w-2xl gap-5 p-5">
      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor="players">
          Players
        </label>
        <input
          id="players"
          disabled
          value="3"
          className="h-10 rounded-md border border-line bg-panel px-3 text-sm"
        />
      </div>

      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor="turnCap">
          Turn cap
        </label>
        <input
          id="turnCap"
          type="number"
          min={6}
          max={80}
          value={turnCap}
          onChange={(event) => setTurnCap(Number(event.target.value))}
          className="h-10 rounded-md border border-line bg-white px-3 text-sm"
        />
      </div>

      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor="complexity">
          Complexity
        </label>
        <input
          id="complexity"
          disabled
          value="small"
          className="h-10 rounded-md border border-line bg-panel px-3 text-sm"
        />
      </div>

      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor="theme">
          Theme hint
        </label>
        <input
          id="theme"
          value={themeHint}
          onChange={(event) => setThemeHint(event.target.value)}
          className="h-10 rounded-md border border-line bg-white px-3 text-sm"
        />
      </div>

      <div className="grid gap-1">
        <label className="text-sm font-medium" htmlFor="model">
          Model override
        </label>
        <input
          id="model"
          value={model}
          onChange={(event) => setModel(event.target.value)}
          className="h-10 rounded-md border border-line bg-white px-3 text-sm"
          placeholder="claude-sonnet-4-6"
        />
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-signal px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        <Play size={16} aria-hidden />
        {submitting ? "Starting" : "Start Run"}
      </button>
    </form>
  );
}
