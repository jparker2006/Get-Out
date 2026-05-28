from __future__ import annotations

import json

from app.agents.base import BaseAgent, EmitCallback
from app.schemas.puzzle import EditorOutput, PuzzleSpec, ValidationReport


class Editor(BaseAgent):
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        super().__init__(name="editor", prompt_name="editor", model=model, emit=emit)

    async def edit(self, puzzle: PuzzleSpec, report: ValidationReport) -> EditorOutput:
        payload = {"puzzle": puzzle.model_dump(mode="json"), "validation_report": report.model_dump(mode="json")}
        return await self.call(
            output_model=EditorOutput,
            tool_name="submit_puzzle_edit",
            tool_description="Submit an edited puzzle or discard decision.",
            messages=[{"role": "user", "content": json.dumps(payload)}],
            max_tokens=16000,
        )

