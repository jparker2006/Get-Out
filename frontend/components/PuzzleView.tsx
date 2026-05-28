"use client";

import { Eye } from "lucide-react";
import { useMemo, useState } from "react";
import type { AgentView, Event as RunEvent, PuzzleObject, PuzzleSpec, WorldState } from "@/lib/types";

type ViewMode = "god" | "p1" | "p2" | "p3";

export function PuzzleView({ events }: { events: RunEvent[] }) {
  const [mode, setMode] = useState<ViewMode>("god");
  const puzzle = useMemo(() => latestPuzzle(events), [events]);
  const world = useMemo(() => latestWorld(events), [events]);

  if (!puzzle || !world) {
    return (
      <section className="panel min-h-96 p-4">
        <h2 className="text-sm font-semibold">World</h2>
        <p className="mt-3 text-sm text-slate-500">Waiting for world state.</p>
      </section>
    );
  }

  const activeView = mode === "god" ? null : puzzle.agents.find((agent) => agent.agent_id === mode) ?? null;
  const objects = Object.values(world.objects).filter((object) => isVisibleObject(object, activeView, world));

  return (
    <section className="panel min-h-96 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{puzzle.metadata.title}</h2>
        <div className="inline-flex overflow-hidden rounded-md border border-line">
          {(["god", "p1", "p2", "p3"] as ViewMode[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMode(item)}
              className={`h-8 px-3 text-xs font-medium ${mode === item ? "bg-ink text-white" : "bg-white text-ink"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 p-4">
        <div className="grid gap-2">
          <h3 className="text-xs font-semibold uppercase text-slate-500">Agents</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {Object.entries(world.agent_locations).map(([agent, location]) => (
              <div key={agent} className="rounded-md border border-line px-3 py-2 text-sm">
                <span className="font-medium">{agent}</span>
                <span className="ml-2 text-slate-600">{location}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-2">
          <h3 className="text-xs font-semibold uppercase text-slate-500">Objects</h3>
          <div className="grid gap-2">
            {objects.map((object) => (
              <ObjectRow key={object.id} object={object} activeView={activeView} world={world} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ObjectRow({
  object,
  activeView,
  world
}: {
  object: PuzzleObject;
  activeView: AgentView | null;
  world: WorldState;
}) {
  const properties = visibleProperties(object, activeView, world);
  return (
    <div className="rounded-md border border-line p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium">{object.name}</div>
          <div className="text-xs text-slate-500">{object.id}</div>
        </div>
        <span className="rounded-md bg-panel px-2 py-1 text-xs text-slate-600">{object.location_id}</span>
      </div>
      <p className="mt-2 text-sm text-slate-700">{object.description}</p>
      {Object.keys(properties).length > 0 ? (
        <dl className="mt-3 grid gap-1 text-xs">
          {Object.entries(properties).map(([key, value]) => (
            <div key={key} className="flex items-center gap-2">
              <Eye size={13} className="text-signal" aria-hidden />
              <dt className="font-medium">{key}</dt>
              <dd className="text-slate-600">{String(value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function latestPuzzle(events: RunEvent[]): PuzzleSpec | null {
  const event = [...events].reverse().find((item) => item.type === "puzzle_generated");
  return (event?.payload.puzzle as unknown as PuzzleSpec) ?? null;
}

function latestWorld(events: RunEvent[]): WorldState | null {
  const event = [...events]
    .reverse()
    .find((item) => ["world_update", "runtime_started", "puzzle_solved", "puzzle_failed"].includes(item.type));
  return (event?.payload.world as unknown as WorldState) ?? null;
}

function isVisibleObject(object: PuzzleObject, activeView: AgentView | null, world: WorldState) {
  if (!activeView) {
    return true;
  }
  const revealed = world.revealed_properties[activeView.agent_id] ?? [];
  return activeView.visible_object_ids.includes(object.id) || revealed.includes(object.id) || revealed.some((item) => item.startsWith(`${object.id}.`));
}

function visibleProperties(object: PuzzleObject, activeView: AgentView | null, world: WorldState) {
  if (!activeView) {
    return object.properties;
  }
  const keys = new Set(activeView.visible_object_properties[object.id] ?? []);
  for (const marker of world.revealed_properties[activeView.agent_id] ?? []) {
    if (marker.startsWith(`${object.id}.`)) {
      keys.add(marker.slice(object.id.length + 1));
    }
  }
  return Object.fromEntries(Object.entries(object.properties).filter(([key]) => keys.has(key)));
}

