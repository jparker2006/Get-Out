from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


EventType = Literal[
    "run_started",
    "designer_phase",
    "designer_message",
    "puzzle_snapshot",
    "puzzle_generated",
    "runtime_started",
    "agent_thought",
    "agent_message_public",
    "agent_message_dm",
    "agent_action",
    "action_result",
    "world_update",
    "puzzle_solved",
    "puzzle_failed",
    "analyst_report",
    "run_completed",
    "error",
]


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")

    run_id: str
    seq: int
    timestamp: float
    type: EventType
    payload: dict[str, Any] = Field(default_factory=dict)

