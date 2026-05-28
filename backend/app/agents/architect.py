from __future__ import annotations

import json

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import RunConfig, SolutionPlan


class Architect(BaseAgent):
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        super().__init__(name="architect", prompt_name="architect", model=model, emit=emit)

    async def design(self, config: RunConfig) -> SolutionPlan:
        return await self.call(
            output_model=SolutionPlan,
            tool_name="submit_solution_plan",
            tool_description="Submit the backward-designed escape-room solution plan.",
            messages=[{"role": "user", "content": json.dumps(config.model_dump(mode="json"))}],
        )

