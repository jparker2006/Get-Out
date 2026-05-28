"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchRuns } from "@/lib/sse";
import type { RunSummary } from "@/lib/types";

export default function RunsPage() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setRuns((await fetchRuns()) as RunSummary[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load runs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main className="mx-auto grid min-h-screen max-w-5xl content-start gap-5 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Past Runs</h1>
          <p className="mt-1 text-sm text-slate-600">Saved traces from local JSON storage.</p>
        </div>
        <div className="flex gap-2">
          <Link className="rounded-md border border-line px-3 py-2 text-sm font-medium" href="/">
            New Run
          </Link>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium"
          >
            <RefreshCw size={15} aria-hidden />
            Refresh
          </button>
        </div>
      </header>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {loading ? <p className="text-sm text-slate-600">Loading.</p> : null}

      <section className="grid gap-3">
        {runs.map((run) => (
          <div
            key={run.run_id}
            className="panel flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <Link
              href={`/runs/${run.run_id}`}
              className="min-w-0 flex-1 hover:text-signal"
            >
              <h2 className="font-semibold">{run.title ?? run.run_id}</h2>
              <p className="mt-1 text-sm text-slate-600">{run.summary ?? run.run_id}</p>
            </Link>
            <div className="flex items-center gap-3">
              <div className="text-right text-sm">
                <div className="font-medium">{run.outcome}</div>
                <div className="text-slate-500">turn {run.turn}</div>
              </div>
              <Link
                href={`/runs/${run.run_id}/replay`}
                className="rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:border-signal"
              >
                Replay
              </Link>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}

