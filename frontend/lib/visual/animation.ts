import type { Action, Event, JsonValue } from "@/lib/types";
import type { AgentId, AnimationCue, VisualState } from "./types";

const AGENT_IDS = new Set<AgentId>(["p1", "p2", "p3"]);

export function cuesFromEvent(event: Event, prev: VisualState): AnimationCue[] {
  switch (event.type) {
    case "action_result": {
      const payload = event.payload as Record<string, JsonValue>;
      if (payload.success !== true) return [];
      const action = payload.action as unknown as Action | undefined;
      if (!action) return [];
      const revealed = (payload.revealed as Record<string, string[]> | undefined) ?? {};
      return cuesFromAction(action, prev, revealed);
    }

    case "agent_message_public": {
      const payload = event.payload as Record<string, JsonValue>;
      const sender = readAgentId(payload.sender);
      const text = typeof payload.text === "string" ? payload.text : null;
      if (!sender || !text) return [];
      return [{ kind: "say-public", sender, text }];
    }

    case "agent_message_dm": {
      const payload = event.payload as Record<string, JsonValue>;
      const sender = readAgentId(payload.sender);
      const recipient = readAgentId(payload.recipient);
      const text = typeof payload.text === "string" ? payload.text : null;
      if (!sender || !recipient || !text) return [];
      return [{ kind: "say-dm", sender, recipient, text }];
    }

    default:
      return [];
  }
}

function cuesFromAction(
  action: Action,
  prev: VisualState,
  revealed: Record<string, string[]>,
): AnimationCue[] {
  const actor = readAgentId(action.actor);
  if (!actor) return [];

  switch (action.verb) {
    case "examine": {
      const objectId = action.targets[0];
      if (!objectId) return [];
      return [{ kind: "examine", actor, objectId }];
    }

    case "move": {
      const target = action.targets[0];
      if (!target) return [];

      if (prev.rooms.some((room) => room.id === target)) {
        const fromRoom = prev.agents.find((agent) => agent.id === actor)?.locationId;
        if (!fromRoom || fromRoom === target) return [];
        return [{ kind: "move-agent", actor, fromRoom, toRoom: target }];
      }

      const obj = prev.objects.find((o) => o.id === target);
      if (!obj) return [];
      if (obj.visualProps.heldBy === actor) {
        return [];
      }
      return [{ kind: "pickup", actor, objectId: target }];
    }

    case "give": {
      const objectId = action.targets[0];
      const recipient = readAgentId((action.args as Record<string, JsonValue> | undefined)?.recipient);
      if (!objectId || !recipient) return [];
      return [{ kind: "give", from: actor, to: recipient, objectId }];
    }

    case "combine": {
      const inputs = action.targets.filter((t) => typeof t === "string");
      const product = (action.args as Record<string, JsonValue> | undefined)?.creates;
      if (inputs.length < 2 || typeof product !== "string") return [];
      return [{ kind: "combine", actor, inputs, product }];
    }

    case "unlock": {
      const objectId = action.targets[0];
      if (!objectId) return [];
      const reveals = extractFirstReveal(revealed);
      return [{ kind: "unlock", actor, objectId, reveals }];
    }

    case "use": {
      const toolId = action.targets[0];
      const doorId = action.targets[1];
      if (!toolId || !doorId) return [];
      const target = prev.objects.find((o) => o.id === doorId);
      if (!target || target.iconKind !== "door") return [];
      return [{ kind: "use-door", actor, toolId, doorId }];
    }

    default:
      return [];
  }
}

function extractFirstReveal(revealed: Record<string, string[]>): string | null {
  for (const list of Object.values(revealed)) {
    for (const item of list) {
      if (!item.includes(".")) return item;
    }
  }
  return null;
}

function readAgentId(value: unknown): AgentId | null {
  if (typeof value !== "string") return null;
  return AGENT_IDS.has(value as AgentId) ? (value as AgentId) : null;
}
