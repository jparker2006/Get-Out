from __future__ import annotations

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import PlayerDecision


class Player(BaseAgent):
    def __init__(self, *, agent_id: str, model: str | None = None, emit: EmitCallback | None = None) -> None:
        self.agent_id = agent_id
        super().__init__(name=f"player_{agent_id}", prompt_name="player", model=model, emit=emit)

    async def take_turn(self, messages: list[dict[str, str]]) -> PlayerDecision:
        return await self.call(
            output_model=PlayerDecision,
            tool_name="submit_player_turn",
            tool_description="Submit exactly one player turn decision.",
            messages=messages,
            max_tokens=2000,
        )

