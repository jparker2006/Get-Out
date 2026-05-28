from __future__ import annotations

import json
from typing import Any

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import AnalystOutput, WorldState


class Analyst(BaseAgent):
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        super().__init__(name="analyst", prompt_name="analyst", model=model, emit=emit)

    async def report(self, *, events: list[dict[str, Any]], final_world: WorldState) -> AnalystOutput:
        payload = {"events": events, "final_world": final_world.model_dump(mode="json")}
        return await self.call(
            output_model=AnalystOutput,
            tool_name="submit_analyst_report",
            tool_description="Submit the markdown post-mortem report.",
            messages=[{"role": "user", "content": json.dumps(payload)}],
            max_tokens=5000,
        )

