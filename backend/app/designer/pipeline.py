from __future__ import annotations

import json
import os
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

from app.agents.adversary import Adversary
from app.agents.architect import Architect
from app.agents.editor import Editor
from app.agents.partitioner import Partitioner
from app.agents.worldsmith import Worldsmith
from app.schemas.puzzle import PuzzleSpec, RunConfig


EmitCallback = Callable[[str, dict[str, Any]], Awaitable[None]]
FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures" / "key_chest_puzzle.json"


def load_fixture_puzzle() -> PuzzleSpec:
    return PuzzleSpec.model_validate_json(FIXTURE_PATH.read_text(encoding="utf-8"))


class DesignerPipeline:
    def __init__(self, *, model: str | None = None, emit: EmitCallback | None = None) -> None:
        self.model = model
        self.emit = emit
        self.adversary = Adversary()

    async def generate(self, config: RunConfig) -> PuzzleSpec:
        if os.getenv("GET_OUT_USE_FIXTURE") == "1" or config.model == "fixture":
            await self._phase("fixture", "started", {"reason": "fixture mode"})
            puzzle = load_fixture_puzzle()
            await self._phase("fixture", "completed", {"title": puzzle.metadata.title})
            return puzzle

        model = config.model or self.model
        last_error: Exception | None = None

        for restart in range(1, 3):
            try:
                await self._phase("architect", "started", {"restart": restart})
                plan = await Architect(model=model, emit=self.emit).design(config)
                await self._phase("architect", "completed", {"restart": restart, "summary": plan.summary})

                await self._phase("worldsmith", "started", {"restart": restart})
                draft = await Worldsmith(model=model, emit=self.emit).build_world(plan)
                await self._phase("worldsmith", "completed", {"restart": restart, "title": draft.metadata.title})

                partition_payload = {
                    "objects": [obj.model_dump(mode="json") for obj in draft.objects],
                    "locations": [loc.model_dump(mode="json") for loc in draft.locations],
                    "win_condition": plan.win_condition.model_dump(mode="json"),
                    "solution_path": [action.model_dump(mode="json") for action in plan.solution_path],
                    "metadata": draft.metadata.model_dump(mode="json"),
                    "constraints": plan.constraints,
                }
                await self._phase("partitioner", "started", {"restart": restart})
                partition = await Partitioner(model=model, emit=self.emit).partition(partition_payload)
                await self._phase("partitioner", "completed", {"restart": restart})

                puzzle = PuzzleSpec(
                    objects=draft.objects,
                    locations=draft.locations,
                    win_condition=plan.win_condition,
                    agents=partition.agents,
                    solution_path=plan.solution_path,
                    metadata=draft.metadata,
                )
                await self._snapshot(puzzle, restart=restart, iteration=0, source="initial")

                discarded = False
                for iteration in range(1, 4):
                    await self._phase("adversary", "started", {"restart": restart, "iteration": iteration})
                    report = self.adversary.validate(puzzle)
                    await self._designer_message("adversary", {"validation_report": report.model_dump(mode="json")})
                    if report.verdict == "pass":
                        await self._phase("adversary", "completed", {"restart": restart, "iteration": iteration})
                        return puzzle

                    await self._phase("editor", "started", {"restart": restart, "iteration": iteration})
                    edit = await Editor(model=model, emit=self.emit).edit(puzzle, report)
                    await self._designer_message("editor", {"decision": edit.decision, "notes": edit.notes})
                    await self._phase("editor", "completed", {"restart": restart, "iteration": iteration})
                    if edit.decision == "discard" or edit.puzzle is None:
                        discarded = True
                        break
                    puzzle = edit.puzzle
                    await self._snapshot(puzzle, restart=restart, iteration=iteration, source="editor")

                if not discarded:
                    await self._phase("adversary", "started", {"restart": restart, "iteration": "final"})
                    final_report = self.adversary.validate(puzzle)
                    await self._designer_message("adversary", {"validation_report": final_report.model_dump(mode="json")})
                    if final_report.verdict == "pass":
                        await self._phase("adversary", "completed", {"restart": restart, "iteration": "final"})
                        return puzzle

                await self._phase("restart", "started", {"restart": restart + 1})
            except Exception as exc:
                last_error = exc
                await self._phase("designer", "failed", {"restart": restart, "error": str(exc)})

        raise RuntimeError("Designer pipeline failed after two full attempts") from last_error

    async def _phase(self, phase: str, status: str, extra: dict[str, Any] | None = None) -> None:
        if self.emit:
            await self.emit("designer_phase", {"phase": phase, "status": status, **(extra or {})})

    async def _designer_message(self, agent: str, payload: dict[str, Any]) -> None:
        if self.emit:
            await self.emit("designer_message", {"agent": agent, **payload})

    async def _snapshot(self, puzzle: PuzzleSpec, *, restart: int, iteration: int, source: str) -> None:
        if not self.emit:
            return
        await self.emit(
            "puzzle_snapshot",
            {
                "restart": restart,
                "iteration": iteration,
                "source": source,
                "puzzle": puzzle.model_dump(mode="json"),
            },
        )
