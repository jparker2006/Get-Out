"use client";

import { useEffect, useRef } from "react";
import type { Event as RunEvent, JsonValue } from "@/lib/types";

const PHASE_COLOR: Record<string, string> = {
  architect: "text-indigo-700",
  worldsmith: "text-emerald-700",
  partitioner: "text-cyan-700",
  adversary: "text-amber-700",
  editor: "text-violet-700",
  restart: "text-slate-500",
  fixture: "text-slate-500",
  designer: "text-rose-700",
};

const TYPE_COLOR: Record<string, string> = {
  run_started: "text-slate-700",
  designer_phase: "text-slate-700",
  designer_message: "text-slate-700",
  puzzle_snapshot: "text-indigo-700",
  puzzle_generated: "text-emerald-700",
  runtime_started: "text-slate-700",
  agent_thought: "text-slate-600",
  agent_message_public: "text-slate-700",
  agent_message_dm: "text-violet-700",
  agent_action: "text-cyan-700",
  action_result: "text-slate-700",
  world_update: "text-slate-500",
  puzzle_solved: "text-emerald-700",
  puzzle_failed: "text-rose-700",
  analyst_report: "text-slate-700",
  run_completed: "text-emerald-700",
  error: "text-rose-700",
};

function get<T = JsonValue>(payload: Record<string, JsonValue>, key: string): T | undefined {
  return payload[key] as T | undefined;
}

function formatPayload(event: RunEvent): React.ReactNode {
  const { type, payload } = event;

  switch (type) {
    case "run_started": {
      const config = get<Record<string, JsonValue>>(payload, "config") ?? {};
      const model = (config.model as string | null) ?? "default";
      const turnCap = config.turn_cap as number | undefined;
      const theme = (config.theme_hint as string | null) ?? "—";
      return `model=${model} · turn_cap=${turnCap ?? "?"} · theme=${theme}`;
    }

    case "designer_phase": {
      const phase = get<string>(payload, "phase") ?? "?";
      const status = get<string>(payload, "status") ?? "?";
      const restart = get<number>(payload, "restart");
      const iter = get<JsonValue>(payload, "iteration");
      const color = PHASE_COLOR[phase] ?? "text-slate-700";
      const extras: string[] = [];
      if (restart !== undefined) extras.push(`restart=${restart}`);
      if (iter !== undefined && iter !== null) extras.push(`iter=${iter}`);
      const summary = get<string>(payload, "summary");
      const title = get<string>(payload, "title");
      return (
        <>
          <span className={`font-semibold ${color}`}>{phase}</span>{" "}
          <span className="text-slate-600">{status}</span>
          {extras.length > 0 ? <span className="ml-2 text-slate-500">{extras.join(" ")}</span> : null}
          {title ? <div className="mt-0.5 text-slate-700">title: {title}</div> : null}
          {summary ? <div className="mt-0.5 italic text-slate-600">{summary}</div> : null}
        </>
      );
    }

    case "designer_message": {
      const agent = get<string>(payload, "agent") ?? "?";
      const color = PHASE_COLOR[agent] ?? "text-slate-700";
      const validation = get<Record<string, JsonValue>>(payload, "validation_report");
      const tool = get<string>(payload, "tool");
      const decision = get<string>(payload, "decision");

      if (validation) {
        const verdict = validation.verdict as string;
        const solvable = validation.solvable as boolean;
        const coop = validation.requires_cooperation as boolean;
        const diagnostics = (validation.diagnostics as string[]) ?? [];
        const verdictColor = verdict === "pass" ? "text-emerald-700" : "text-rose-700";
        return (
          <>
            <span className={`font-semibold ${color}`}>{agent}</span>{" "}
            verdict=<span className={verdictColor}>{verdict}</span>{" "}
            solvable={String(solvable)} coop={String(coop)}
            {diagnostics.length > 0 ? (
              <ul className="ml-4 mt-1 list-disc space-y-0.5 text-rose-700">
                {diagnostics.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            ) : null}
          </>
        );
      }

      if (decision) {
        const notes = (get<string[]>(payload, "notes") ?? []) as string[];
        return (
          <>
            <span className={`font-semibold ${color}`}>{agent}</span> decision=
            <span className={decision === "edit" ? "text-violet-700" : "text-slate-700"}>{decision}</span>
            {notes.length > 0 ? (
              <ul className="ml-4 mt-1 list-disc space-y-0.5 text-slate-600">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            ) : null}
          </>
        );
      }

      if (tool) {
        const tokens = get<Record<string, number>>(payload, "tokens") ?? {};
        return (
          <>
            <span className={`font-semibold ${color}`}>{agent}</span> tool={tool}
            <span className="ml-2 text-slate-500">
              in={tokens.input ?? "?"} · out={tokens.output ?? "?"}
            </span>
          </>
        );
      }

      return <span className="font-semibold">{agent}</span>;
    }

    case "puzzle_generated": {
      const puzzle = get<Record<string, JsonValue>>(payload, "puzzle");
      const meta = (puzzle?.metadata as Record<string, JsonValue> | undefined) ?? {};
      return (
        <>
          <span className="font-semibold">{(meta.title as string) ?? "puzzle"}</span>
          {meta.summary ? <div className="text-slate-600 italic mt-0.5">{meta.summary as string}</div> : null}
        </>
      );
    }

    case "puzzle_snapshot": {
      const restart = get<number>(payload, "restart");
      const iteration = get<number>(payload, "iteration");
      const source = get<string>(payload, "source") ?? "?";
      const puzzle = get<Record<string, JsonValue>>(payload, "puzzle") ?? {};
      const meta = (puzzle.metadata as Record<string, JsonValue> | undefined) ?? {};
      const objects = (puzzle.objects as JsonValue[] | undefined) ?? [];
      const locations = (puzzle.locations as JsonValue[] | undefined) ?? [];
      const path = (puzzle.solution_path as Record<string, JsonValue>[] | undefined) ?? [];
      const wc = (puzzle.win_condition as Record<string, JsonValue> | undefined) ?? {};
      const wcType = (wc.type as string) ?? "?";
      const wcSpec = (wc.spec as Record<string, JsonValue> | undefined) ?? {};
      let wcSummary = `${wcType}: ${JSON.stringify(wcSpec)}`;
      if (wcType === "object_property") {
        const oid = wcSpec.object_id ?? wcSpec.object ?? "?";
        const prop = wcSpec.property ?? wcSpec.attr ?? "?";
        const eq = "equals" in wcSpec ? wcSpec.equals : wcSpec.value;
        wcSummary = `${oid}.${prop} == ${JSON.stringify(eq)}`;
        const usingWrongKeys =
          !("object_id" in wcSpec) || !("property" in wcSpec) || !("equals" in wcSpec);
        if (usingWrongKeys) wcSummary += " ⚠ non-canonical spec keys";
      } else if (wcType === "object_in_location") {
        wcSummary = `${wcSpec.object_id ?? "?"} in ${wcSpec.location_id ?? "?"}`;
      }
      const last = path[path.length - 1];
      const lastSummary = last
        ? `${last.actor} ${last.verb} [${((last.targets as string[]) ?? []).join(", ")}]`
        : "—";
      return (
        <>
          <span className="font-semibold text-indigo-700">{(meta.title as string) ?? "puzzle"}</span>
          <span className="ml-2 text-slate-500">
            {source} · restart {restart ?? "?"} · iter {iteration ?? "?"}
          </span>
          <div className="mt-1 grid gap-0.5 text-slate-700">
            <div>
              <span className="text-slate-500">win:</span> {wcSummary}
            </div>
            <div>
              <span className="text-slate-500">final:</span> {lastSummary}
            </div>
            <div className="text-slate-500">
              {objects.length} objects · {locations.length} locations · {path.length} steps
            </div>
          </div>
          <details className="mt-1">
            <summary className="cursor-pointer text-slate-500 hover:text-slate-800">full JSON</summary>
            <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-[10px]">
              {JSON.stringify(puzzle, null, 2)}
            </pre>
          </details>
        </>
      );
    }

    case "runtime_started":
      return "world initialized";

    case "agent_thought": {
      const agent = get<string>(payload, "agent") ?? "?";
      const tool = get<string>(payload, "tool");
      return (
        <>
          <span className="font-semibold">{agent}</span>
          {tool ? <span className="ml-2 text-slate-500">tool={tool}</span> : null}
        </>
      );
    }

    case "agent_message_public": {
      const sender = get<string>(payload, "sender") ?? "?";
      const text = get<string>(payload, "text") ?? "";
      return (
        <>
          <span className="font-semibold">{sender}:</span> {text}
        </>
      );
    }

    case "agent_message_dm": {
      const sender = get<string>(payload, "sender") ?? "?";
      const recipient = get<string>(payload, "recipient") ?? "?";
      const text = get<string>(payload, "text") ?? "";
      return (
        <>
          <span className="font-semibold">{sender}</span>
          <span className="text-slate-500"> → </span>
          <span className="font-semibold">{recipient}:</span> {text}
        </>
      );
    }

    case "agent_action": {
      const action = (get<Record<string, JsonValue>>(payload, "action") ?? {}) as Record<string, JsonValue>;
      const decision = (get<Record<string, JsonValue>>(payload, "decision") ?? {}) as Record<string, JsonValue>;
      const actor =
        (get<string>(payload, "actor") as string | undefined) ??
        (action.actor as string | undefined) ??
        (decision.actor as string | undefined) ??
        "?";
      const verb = (action.verb as string | undefined) ?? (decision.type as string | undefined);
      const targets = (action.targets as string[] | undefined) ?? [];
      const target = decision.target as string | undefined;
      const targetText = targets.length ? `[${targets.join(", ")}]` : target ? `[${target}]` : "";
      return (
        <>
          <span className="font-semibold">{actor}</span> {verb} {targetText}
        </>
      );
    }

    case "action_result": {
      const nested = (get<Record<string, JsonValue>>(payload, "result") ?? {}) as Record<string, JsonValue>;
      const success =
        (get<boolean>(payload, "success") as boolean | undefined) ??
        (nested.success as boolean | undefined);
      const message =
        (get<string>(payload, "message") as string | undefined) ??
        (nested.message as string | undefined);
      return (
        <>
          <span className={success ? "text-emerald-700" : "text-rose-700"}>
            {success ? "ok" : "fail"}
          </span>
          {message ? <span className="ml-2">{message}</span> : null}
        </>
      );
    }

    case "world_update": {
      const world = get<Record<string, JsonValue>>(payload, "world");
      const turn = world?.turn as number | undefined;
      return `turn ${turn ?? "?"}`;
    }

    case "puzzle_solved":
      return <span className="font-semibold text-emerald-700">SOLVED</span>;

    case "puzzle_failed": {
      const reason = get<string>(payload, "reason");
      return (
        <>
          <span className="font-semibold text-rose-700">FAILED</span>
          {reason ? <span className="ml-2">{reason}</span> : null}
        </>
      );
    }

    case "analyst_report":
      return "report generated";

    case "run_completed": {
      const solved = get<boolean>(payload, "solved");
      const error = get<string>(payload, "error");
      return (
        <>
          <span className={solved ? "text-emerald-700" : "text-rose-700"}>
            {solved ? "solved" : "not solved"}
          </span>
          {error ? <span className="ml-2 text-rose-700">{error}</span> : null}
        </>
      );
    }

    case "error": {
      const message = get<string>(payload, "message") ?? "error";
      const errType = get<string>(payload, "error_type");
      return (
        <span className="text-rose-700">
          {errType ? `[${errType}] ` : ""}
          {message}
        </span>
      );
    }

    default:
      return <span className="text-slate-500">{JSON.stringify(payload)}</span>;
  }
}

export function LiveTrace({ events }: { events: RunEvent[] }) {
  const scrollRef = useRef<HTMLOListElement>(null);
  const pinnedRef = useRef(true);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinnedRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [events.length]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
  }

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Trace</h2>
        <span className="text-xs text-slate-500">{events.length} events</span>
      </div>
      <ol
        ref={scrollRef}
        onScroll={onScroll}
        className="max-h-[32rem] overflow-auto p-4 text-xs"
      >
        {events.map((event) => {
          const typeColor = TYPE_COLOR[event.type] ?? "text-slate-700";
          return (
            <li
              key={event.seq}
              className="grid grid-cols-[2.5rem_9rem_1fr] gap-3 border-b border-line py-1.5 last:border-0"
            >
              <span className="text-slate-400 tabular-nums">#{event.seq}</span>
              <span className={`font-mono ${typeColor}`}>{event.type}</span>
              <div className="break-words text-slate-800">{formatPayload(event)}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
