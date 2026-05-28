export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface Position {
  x: number;
  y: number;
}

export interface PuzzleObject {
  id: string;
  name: string;
  properties: Record<string, JsonValue>;
  location_id: string;
  description: string;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  connections: string[];
  position?: Position | null;
}

export interface AgentView {
  agent_id: string;
  visible_object_ids: string[];
  visible_object_properties: Record<string, string[]>;
  visible_location_ids: string[];
  known_facts: string[];
  allowed_action_types: string[];
}

export interface WinCondition {
  type: "object_property" | "object_in_location" | "compound";
  spec: Record<string, JsonValue>;
}

export interface Action {
  actor: string;
  verb: "examine" | "use" | "combine" | "move" | "unlock" | "give" | "say";
  targets: string[];
  args: Record<string, JsonValue>;
}

export interface ActionResult {
  action: Action;
  success: boolean;
  message: string;
  changes: Record<string, JsonValue>;
  revealed: Record<string, string[]>;
  solved: boolean;
}

export interface PuzzleMetadata {
  title: string;
  summary: string;
  difficulty: string;
  theme?: string | null;
  designer_notes: string[];
}

export interface PuzzleSpec {
  objects: PuzzleObject[];
  locations: Location[];
  win_condition: WinCondition;
  agents: AgentView[];
  solution_path: Action[];
  metadata: PuzzleMetadata;
}

export interface WorldState {
  objects: Record<string, PuzzleObject>;
  agent_locations: Record<string, string>;
  revealed_properties: Record<string, string[]>;
  turn: number;
  solved: boolean;
  history: ActionResult[];
}

export interface RunConfig {
  num_players: number;
  turn_cap: number;
  complexity: "small";
  model?: string | null;
  theme_hint?: string | null;
}

export type EventType =
  | "run_started"
  | "designer_phase"
  | "designer_message"
  | "puzzle_snapshot"
  | "puzzle_generated"
  | "runtime_started"
  | "agent_thought"
  | "agent_message_public"
  | "agent_message_dm"
  | "agent_action"
  | "action_result"
  | "world_update"
  | "puzzle_solved"
  | "puzzle_failed"
  | "analyst_report"
  | "run_completed"
  | "error";

export interface Event {
  run_id: string;
  seq: number;
  timestamp: number;
  type: EventType;
  payload: Record<string, JsonValue>;
}

export interface RunSummary {
  run_id: string;
  created_at: number;
  outcome: string;
  turn: number;
  turn_cap?: number | null;
  title?: string | null;
  summary?: string | null;
}

export interface SavedRun {
  run_id: string;
  config: RunConfig;
  puzzle?: PuzzleSpec | null;
  events: Event[];
  analyst?: string | null;
}
