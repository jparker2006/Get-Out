from __future__ import annotations

import json

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import SolutionPlan, WorldDraft


class Worldsmith(BaseAgent):
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        super().__init__(name="worldsmith", prompt_name="worldsmith", model=model, emit=emit)

    async def build_world(self, plan: SolutionPlan) -> WorldDraft:
        return await self.call(
            output_model=WorldDraft,
            tool_name="submit_world_draft",
            tool_description="Submit objects, locations, and puzzle metadata supporting the solution.",
            messages=[{"role": "user", "content": json.dumps(plan.model_dump(mode="json"))}],
        )

