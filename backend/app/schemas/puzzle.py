from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


Verb = Literal["examine", "use", "combine", "move", "unlock", "give", "say"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Position(StrictModel):
    x: float
    y: float


class Object(StrictModel):
    id: str
    name: str
    properties: dict[str, Any] = Field(default_factory=dict)
    location_id: str
    description: str


class Location(StrictModel):
    id: str
    name: str
    description: str
    connections: list[str] = Field(default_factory=list)
    position: Position | None = None


class AgentView(StrictModel):
    agent_id: str
    visible_object_ids: list[str] = Field(default_factory=list)
    visible_object_properties: dict[str, list[str]] = Field(default_factory=dict)
    visible_location_ids: list[str] = Field(default_factory=list)
    known_facts: list[str] = Field(default_factory=list)
    allowed_action_types: list[str] = Field(default_factory=list)
    starting_location: str | None = None

    @model_validator(mode="after")
    def validate_v1_communication(self) -> AgentView:
        if "say" not in self.allowed_action_types:
            raise ValueError("Every v1 AgentView.allowed_action_types must include 'say'")
        if self.starting_location is not None and self.starting_location not in self.visible_location_ids:
            raise ValueError(
                f"starting_location '{self.starting_location}' must be in visible_location_ids"
            )
        return self


class WinCondition(StrictModel):
    type: Literal["object_property", "object_in_location", "compound"]
    spec: dict[str, Any] = Field(default_factory=dict)


class Action(StrictModel):
    actor: str
    verb: Verb
    targets: list[str] = Field(default_factory=list)
    args: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_v1_targets(self) -> Action:
        agent_targets = sorted({target for target in self.targets if target in {"p1", "p2", "p3"}})
        if agent_targets:
            raise ValueError(
                "Action.targets must be object_ids or location_ids, not agent ids. "
                f"Got agent targets {agent_targets}. For give, put the recipient in args.recipient; "
                "for say, use an empty targets list and put text in args.text."
            )
        if self.verb == "say" and self.targets:
            raise ValueError("say actions must use an empty targets list and put text in args.text")
        if self.verb == "say" and not isinstance(self.args.get("text"), str):
            raise ValueError("say actions must include args.text")
        if self.verb == "examine" and len(self.targets) != 1:
            raise ValueError("examine actions must have exactly one target")
        if self.verb == "move" and len(self.targets) not in {1, 2}:
            raise ValueError("move actions must have one location/object target, or [object_id, location_id]")
        if self.verb == "use" and len(self.targets) != 2:
            raise ValueError("use actions must have exactly two object targets: [tool_id, target_id]")
        if self.verb == "combine" and len(self.targets) < 2:
            raise ValueError("combine actions must have at least two object targets")
        if self.verb == "give":
            if len(self.targets) != 1:
                raise ValueError("give actions must have exactly one object target")
            if self.args.get("recipient") not in {"p1", "p2", "p3"}:
                raise ValueError("give actions must include args.recipient as p1, p2, or p3")
        return self


class ActionResult(StrictModel):
    action: Action
    success: bool
    message: str
    changes: dict[str, Any] = Field(default_factory=dict)
    revealed: dict[str, list[str]] = Field(default_factory=dict)
    solved: bool = False


class PuzzleMetadata(StrictModel):
    title: str
    summary: str
    difficulty: str = "small"
    theme: str | None = None
    designer_notes: list[str] = Field(default_factory=list)


class PuzzleSpec(StrictModel):
    objects: list[Object] = Field(min_length=5, max_length=8)
    locations: list[Location] = Field(min_length=2, max_length=3)
    win_condition: WinCondition
    agents: list[AgentView] = Field(min_length=3, max_length=3)
    solution_path: list[Action] = Field(default_factory=list)
    metadata: PuzzleMetadata

    @model_validator(mode="after")
    def validate_v1_agent_ids(self) -> PuzzleSpec:
        agent_ids = [agent.agent_id for agent in self.agents]
        if sorted(agent_ids) != ["p1", "p2", "p3"]:
            raise ValueError("PuzzleSpec.agents must contain exactly p1, p2, and p3 for v1")
        invalid_actors = sorted({action.actor for action in self.solution_path if action.actor not in {"p1", "p2", "p3"}})
        if invalid_actors:
            raise ValueError(f"solution_path actors must be p1, p2, or p3; got {invalid_actors}")
        return self



class WorldState(StrictModel):
    objects: dict[str, Object]
    agent_locations: dict[str, str]
    revealed_properties: dict[str, set[str]] = Field(default_factory=dict)
    turn: int = 0
    solved: bool = False
    history: list[ActionResult] = Field(default_factory=list)


class RunConfig(StrictModel):
    num_players: int = 3
    turn_cap: int = 60
    complexity: Literal["small"] = "small"
    model: str | None = None
    theme_hint: str | None = None


class SolutionPlan(StrictModel):
    summary: str
    win_condition: WinCondition
    solution_path: list[Action]
    constraints: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_v1_actor_ids(self) -> SolutionPlan:
        invalid_actors = sorted({action.actor for action in self.solution_path if action.actor not in {"p1", "p2", "p3"}})
        if invalid_actors:
            raise ValueError(f"solution_path actors must be p1, p2, or p3; got {invalid_actors}")
        return self


class WorldDraft(StrictModel):
    objects: list[Object] = Field(min_length=5, max_length=8)
    locations: list[Location] = Field(min_length=2, max_length=3)
    metadata: PuzzleMetadata


class PartitionOutput(StrictModel):
    agents: list[AgentView] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def validate_v1_agent_ids(self) -> PartitionOutput:
        agent_ids = [agent.agent_id for agent in self.agents]
        if sorted(agent_ids) != ["p1", "p2", "p3"]:
            raise ValueError("agents must contain exactly p1, p2, and p3 for v1")
        return self


class ValidationReport(StrictModel):
    verdict: Literal["pass", "fail"]
    solvable: bool
    requires_cooperation: bool
    diagnostics: list[str] = Field(default_factory=list)
    solo_solvers: list[str] = Field(default_factory=list)


class EditorOutput(StrictModel):
    decision: Literal["edit", "discard"]
    puzzle: PuzzleSpec | None = None
    notes: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _require_puzzle_when_editing(self) -> "EditorOutput":
        if self.decision == "edit" and self.puzzle is None:
            raise ValueError("decision='edit' requires a non-null puzzle field")
        return self


class PlayerDecision(StrictModel):
    type: Literal["examine", "send_public", "send_dm", "act", "wait"]
    target: str | None = None
    text: str | None = None
    recipient: str | None = None
    action: Action | None = None

    @model_validator(mode="after")
    def validate_required_fields_for_type(self) -> "PlayerDecision":
        if self.type == "examine" and not (self.target and self.target.strip()):
            raise ValueError("type='examine' requires a non-empty target object id")
        if self.type == "send_public" and not (self.text and self.text.strip()):
            raise ValueError("type='send_public' requires non-empty text")
        if self.type == "send_dm":
            if not (self.recipient and self.recipient.strip()):
                raise ValueError("type='send_dm' requires a non-empty recipient")
            if not (self.text and self.text.strip()):
                raise ValueError("type='send_dm' requires non-empty text")
        if self.type == "act" and self.action is None:
            raise ValueError("type='act' requires a non-null action")
        return self


class AnalystOutput(StrictModel):
    markdown: str
