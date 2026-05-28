from __future__ import annotations

import json
from typing import Any

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import PartitionOutput


class Partitioner(BaseAgent):
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        super().__init__(name="partitioner", prompt_name="partitioner", model=model, emit=emit)

    async def partition(self, puzzle_payload: dict[str, Any]) -> PartitionOutput:
        return await self.call(
            output_model=PartitionOutput,
            tool_name="submit_agent_views",
            tool_description="Submit exactly three partitioned AgentView records.",
            messages=[{"role": "user", "content": json.dumps(puzzle_payload)}],
        )
