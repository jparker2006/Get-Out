import type { Event as RunEvent, JsonValue } from "./types";

interface RunBundle {
  run_id: string;
  config: Record<string, JsonValue> | null;
  puzzle: Record<string, JsonValue> | null;
  events: RunEvent[];
  analyst: string | null;
}

export function formatRunForCopy(run: RunBundle): string {
  const lines: string[] = [];
  lines.push(`# Run ${run.run_id}`);
  lines.push("");

  lines.push("## Config");
  lines.push("```json");
  lines.push(JSON.stringify(run.config ?? {}, null, 2));
  lines.push("```");
  lines.push("");

  const terminal = [...run.events].reverse().find(
    (e) => e.type === "run_completed" || e.type === "error"
  );
  const solved =
    terminal?.type === "run_completed" && (terminal.payload as { solved?: boolean }).solved === true;
  const errorMsg =
    terminal?.type === "error" || (terminal?.payload as { error?: string })?.error
      ? (terminal.payload as { message?: string; error?: string }).message ??
        (terminal.payload as { error?: string }).error
      : null;
  lines.push("## Outcome");
  lines.push(
    `solved=${solved} · events=${run.events.length}` + (errorMsg ? ` · error=${errorMsg}` : "")
  );
  lines.push("");

  lines.push("## Puzzle (final persisted)");
  if (run.puzzle) {
    lines.push("```json");
    lines.push(JSON.stringify(run.puzzle, null, 2));
    lines.push("```");
  } else {
    lines.push("_(no puzzle persisted — designer pipeline did not produce one)_");
  }
  lines.push("");

  lines.push(`## Trace (${run.events.length} events, JSONL)`);
  lines.push("```jsonl");
  for (const e of run.events) {
    lines.push(`#${e.seq} ${e.type} ${JSON.stringify(e.payload)}`);
  }
  lines.push("```");
  lines.push("");

  if (run.analyst) {
    lines.push("## Analyst Report");
    lines.push(run.analyst);
    lines.push("");
  }

  return lines.join("\n");
}
