import type { Event, JsonValue, PuzzleObject, PuzzleSpec, WorldState } from "@/lib/types";
import { objectToIconKind } from "./iconKind";
import type {
  AgentId,
  VisualAgent,
  VisualChatMessage,
  VisualObject,
  VisualRoom,
  VisualState,
} from "./types";

const AGENT_IDS: AgentId[] = ["p1", "p2", "p3"];

const SNAPSHOT_TYPES = new Set([
  "world_update",
  "runtime_started",
  "puzzle_solved",
  "puzzle_failed",
]);

export const EMPTY_STATE: VisualState = {
  rooms: [],
  objects: [],
  agents: [],
  heldBy: { p1: [], p2: [], p3: [] },
  chat: [],
  turn: 0,
  solved: false,
  outcome: "running",
};

export function reduce(events: Event[], cursor: number = events.length): VisualState {
  const stop = Math.max(0, Math.min(cursor, events.length));
  let world: WorldState | null = null;
  let puzzle: PuzzleSpec | null = null;
  for (let i = stop - 1; i >= 0; i--) {
    const event = events[i];
    if (!world && SNAPSHOT_TYPES.has(event.type)) {
      world = (event.payload.world as unknown as WorldState) ?? null;
    }
    if (!puzzle && event.type === "puzzle_generated") {
      puzzle = (event.payload.puzzle as unknown as PuzzleSpec) ?? null;
    }
    if (world && puzzle) break;
  }
  if (!world || !puzzle) return EMPTY_STATE;

  const base = snapshotToState(world, puzzle);
  const chat: VisualChatMessage[] = [];
  let outcome: VisualState["outcome"] = world.solved ? "solved" : "running";

  for (let i = 0; i < stop; i++) {
    const event = events[i];
    if (event.type === "agent_message_public" || event.type === "agent_message_dm") {
      const msg = chatMessageFrom(event);
      if (msg) chat.push(msg);
    } else if (event.type === "puzzle_solved") {
      outcome = "solved";
    } else if (event.type === "puzzle_failed") {
      outcome = "failed";
    }
  }

  return { ...base, chat, outcome };
}

export function applyDelta(prev: VisualState, event: Event, puzzle: PuzzleSpec | null): VisualState {
  if (SNAPSHOT_TYPES.has(event.type)) {
    const world = (event.payload.world as unknown as WorldState) ?? null;
    if (!world || !puzzle) return prev;
    const base = snapshotToState(world, puzzle);
    let outcome = prev.outcome;
    if (event.type === "puzzle_solved") outcome = "solved";
    else if (event.type === "puzzle_failed") outcome = "failed";
    else if (world.solved) outcome = "solved";
    return { ...base, chat: prev.chat, outcome };
  }

  if (event.type === "agent_message_public" || event.type === "agent_message_dm") {
    const msg = chatMessageFrom(event);
    if (!msg) return prev;
    return { ...prev, chat: [...prev.chat, msg] };
  }

  if (event.type === "puzzle_solved") return { ...prev, outcome: "solved" };
  if (event.type === "puzzle_failed") return { ...prev, outcome: "failed" };

  return prev;
}

function snapshotToState(
  world: WorldState,
  puzzle: PuzzleSpec,
): Omit<VisualState, "chat" | "outcome"> {
  const rooms: VisualRoom[] = puzzle.locations.map((loc) => ({
    id: loc.id,
    name: loc.name,
    connections: loc.connections,
    position: loc.position ?? null,
    dimmed: false,
  }));

  const heldBy: Record<AgentId, string[]> = { p1: [], p2: [], p3: [] };
  const objects: VisualObject[] = [];
  for (const [oid, raw] of Object.entries(world.objects)) {
    const obj = raw as unknown as PuzzleObject;
    const props = (obj.properties ?? {}) as Record<string, JsonValue>;
    const holder = readAgentId(props.held_by);
    if (holder) heldBy[holder].push(oid);
    objects.push({
      id: oid,
      name: obj.name,
      locationId: obj.location_id,
      iconKind: objectToIconKind(obj),
      properties: props,
      visualProps: {
        hidden: Boolean(props.hidden),
        heldBy: holder,
      },
    });
  }

  const agents: VisualAgent[] = [];
  for (const [aid, locationId] of Object.entries(world.agent_locations)) {
    const agentId = readAgentId(aid);
    if (agentId) agents.push({ id: agentId, locationId });
  }

  return {
    rooms,
    objects,
    agents,
    heldBy,
    turn: world.turn,
    solved: world.solved,
  };
}

function chatMessageFrom(event: Event): VisualChatMessage | null {
  const payload = event.payload as Record<string, JsonValue>;
  const sender = readAgentId(payload.sender);
  const text = typeof payload.text === "string" ? payload.text : null;
  if (!sender || !text) return null;
  const recipient = event.type === "agent_message_dm" ? readAgentId(payload.recipient) : null;
  return {
    seq: event.seq,
    sender,
    text,
    ...(recipient ? { recipient } : {}),
  };
}

function readAgentId(value: unknown): AgentId | null {
  if (typeof value !== "string") return null;
  return AGENT_IDS.includes(value as AgentId) ? (value as AgentId) : null;
}
