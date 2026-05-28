"use client";

import type { Event as RunEvent } from "@/lib/types";

export function AnalystReport({ events }: { events: RunEvent[] }) {
  const report = [...events].reverse().find((event) => event.type === "analyst_report")?.payload.markdown;
  if (!report) {
    return null;
  }
  return (
    <section className="panel p-4">
      <h2 className="text-sm font-semibold">Analyst Report</h2>
      <article className="mt-3 whitespace-pre-wrap text-sm leading-6">{String(report)}</article>
    </section>
  );
}

