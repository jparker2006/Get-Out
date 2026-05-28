import type { JsonValue, Position } from "@/lib/types";

export type AgentId = "p1" | "p2" | "p3";

export type Viewer = { mode: "god" } | { mode: "agent"; agentId: AgentId };

export type IconKind =
  | "door"
  | "key"
  | "keycard"
  | "safe"
  | "chest"
  | "lock"
  | "terminal"
  | "paper"
  | "light"
  | "lever"
  | "jar"
  | "monocle"
  | "generic";

export interface VisualRoom {
  id: string;
  name: string;
  connections: string[];
  position?: Position | null;
  dimmed: boolean;
}

export interface VisualObject {
  id: string;
  name: string;
  locationId: string;
  iconKind: IconKind;
  properties: Record<string, JsonValue | "<examine to reveal>">;
  visualProps: {
    hidden: boolean;
    heldBy: AgentId | null;
  };
}

export interface VisualAgent {
  id: AgentId;
  locationId: string;
}

export interface VisualChatMessage {
  seq: number;
  sender: AgentId;
  text: string;
  recipient?: AgentId;
}

export interface VisualState {
  rooms: VisualRoom[];
  objects: VisualObject[];
  agents: VisualAgent[];
  heldBy: Record<AgentId, string[]>;
  chat: VisualChatMessage[];
  turn: number;
  solved: boolean;
  outcome: "running" | "solved" | "failed";
}

export type AnimationCue =
  | { kind: "examine"; actor: AgentId; objectId: string }
  | { kind: "move-agent"; actor: AgentId; fromRoom: string; toRoom: string }
  | { kind: "pickup"; actor: AgentId; objectId: string }
  | { kind: "give"; from: AgentId; to: AgentId; objectId: string }
  | { kind: "combine"; actor: AgentId; inputs: string[]; product: string }
  | { kind: "unlock"; actor: AgentId; objectId: string; reveals: string | null }
  | { kind: "use-door"; actor: AgentId; toolId: string; doorId: string }
  | { kind: "say-public"; sender: AgentId; text: string }
  | { kind: "say-dm"; sender: AgentId; recipient: AgentId; text: string };
