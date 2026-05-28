from __future__ import annotations

import asyncio
import json
import os
import time
import uuid
from pathlib import Path
from typing import Any

from app.agents.analyst import Analyst
from app.designer.pipeline import DesignerPipeline
from app.events import EventBroadcaster, event_from_jsonl
from app.runtime.loop import run_turn_loop
from app.schemas.events import Event, EventType
from app.schemas.puzzle import AnalystOutput, PuzzleSpec, RunConfig, WorldState


PROJECT_ROOT = Path(__file__).resolve().parents[2]
RUNS_ROOT = Path(os.getenv("GET_OUT_RUNS_DIR", PROJECT_ROOT / "runs"))


class RunStore:
    def __init__(self, root: Path = RUNS_ROOT, broadcaster: EventBroadcaster | None = None) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        self.broadcaster = broadcaster or EventBroadcaster()
        self._locks: dict[str, asyncio.Lock] = {}
        self._next_seq: dict[str, int] = {}

    def run_dir(self, run_id: str) -> Path:
        return self.root / run_id

    def trace_path(self, run_id: str) -> Path:
        return self.run_dir(run_id) / "trace.jsonl"

    def create_run(self, config: RunConfig) -> str:
        run_id = f"{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}"
        directory = self.run_dir(run_id)
        directory.mkdir(parents=True, exist_ok=False)
        (directory / "config.json").write_text(config.model_dump_json(indent=2), encoding="utf-8")
        self.trace_path(run_id).touch()
        self._next_seq[run_id] = 0
        return run_id

    async def emit(self, run_id: str, event_type: EventType, payload: dict[str, Any] | None = None) -> Event:
        lock = self._locks.setdefault(run_id, asyncio.Lock())
        async with lock:
            seq = self._next_seq.get(run_id)
            if seq is None:
                seq = self._read_next_seq(run_id)
            event = Event(
                run_id=run_id,
                seq=seq,
                timestamp=time.time(),
                type=event_type,
                payload=payload or {},
            )
            with self.trace_path(run_id).open("a", encoding="utf-8") as handle:
                handle.write(event.model_dump_json() + "\n")
            self._next_seq[run_id] = seq + 1
        await self.broadcaster.publish(event)
        return event

    def _read_next_seq(self, run_id: str) -> int:
        events = self.read_events(run_id)
        return events[-1].seq + 1 if events else 0

    def read_events(self, run_id: str, last_seq: int | None = None) -> list[Event]:
        path = self.trace_path(run_id)
        if not path.exists():
            return []
        events = [event_from_jsonl(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        if last_seq is not None:
            events = [event for event in events if event.seq > last_seq]
        return events

    def write_puzzle(self, run_id: str, puzzle: PuzzleSpec) -> None:
        (self.run_dir(run_id) / "puzzle.json").write_text(puzzle.model_dump_json(indent=2), encoding="utf-8")

    def write_analyst(self, run_id: str, markdown: str) -> None:
        (self.run_dir(run_id) / "analyst.md").write_text(markdown, encoding="utf-8")

    def get_run(self, run_id: str) -> dict[str, Any]:
        directory = self.run_dir(run_id)
        if not directory.exists():
            raise FileNotFoundError(run_id)

        def read_json(name: str) -> Any | None:
            path = directory / name
            return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

        analyst_path = directory / "analyst.md"
        return {
            "run_id": run_id,
            "config": read_json("config.json"),
            "puzzle": read_json("puzzle.json"),
            "events": [event.model_dump(mode="json") for event in self.read_events(run_id)],
            "analyst": analyst_path.read_text(encoding="utf-8") if analyst_path.exists() else None,
        }

    def list_runs(self) -> list[dict[str, Any]]:
        summaries: list[dict[str, Any]] = []
        for directory in sorted(self.root.iterdir(), reverse=True):
            if not directory.is_dir():
                continue
            run_id = directory.name
            events = self.read_events(run_id)
            config_path = directory / "config.json"
            puzzle_path = directory / "puzzle.json"
            config = json.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}
            puzzle = json.loads(puzzle_path.read_text(encoding="utf-8")) if puzzle_path.exists() else None
            outcome = next(
                (
                    event.type
                    for event in reversed(events)
                    if event.type in {"puzzle_solved", "puzzle_failed", "error"}
                ),
                "running" if events else "created",
            )
            turn = next(
                (
                    event.payload.get("turn")
                    for event in reversed(events)
                    if isinstance(event.payload.get("turn"), int)
                ),
                0,
            )
            summaries.append(
                {
                    "run_id": run_id,
                    "created_at": directory.stat().st_mtime,
                    "outcome": outcome,
                    "turn": turn,
                    "turn_cap": config.get("turn_cap"),
                    "title": puzzle.get("metadata", {}).get("title") if puzzle else None,
                    "summary": puzzle.get("metadata", {}).get("summary") if puzzle else None,
                }
            )
        return summaries


store = RunStore()


async def orchestrate_run(run_id: str, config: RunConfig) -> None:
    events: list[Event] = []

    async def emit(event_type: EventType, payload: dict[str, Any] | None = None) -> Event:
        event = await store.emit(run_id, event_type, payload)
        events.append(event)
        if event_type == "puzzle_snapshot" and payload and isinstance(payload.get("puzzle"), dict):
            try:
                snapshot = PuzzleSpec.model_validate(payload["puzzle"])
                store.write_puzzle(run_id, snapshot)
            except Exception:
                pass
        return event

    await emit("run_started", {"config": config.model_dump(mode="json")})
    try:
        puzzle = await DesignerPipeline(model=config.model, emit=emit).generate(config)
        store.write_puzzle(run_id, puzzle)
        await emit("puzzle_generated", {"puzzle": puzzle.model_dump(mode="json")})

        final_world = await run_turn_loop(puzzle=puzzle, config=config, emit=emit, events=events)
        analyst = await build_analyst_report(config=config, events=events, final_world=final_world)
        store.write_analyst(run_id, analyst.markdown)
        await emit("analyst_report", {"markdown": analyst.markdown})
        await emit(
            "run_completed",
            {
                "solved": final_world.solved,
                "turn": final_world.turn,
                "token_usage_note": "Per-agent token usage is included in designer_message and agent_thought events.",
            },
        )
    except Exception as exc:
        await emit("error", {"message": str(exc), "error_type": exc.__class__.__name__})
        await emit("run_completed", {"solved": False, "error": str(exc)})


async def build_analyst_report(
    *,
    config: RunConfig,
    events: list[Event],
    final_world: WorldState,
) -> AnalystOutput:
    if config.model == "fixture" or not os.getenv("ANTHROPIC_API_KEY"):
        outcome = "solved" if final_world.solved else "failed"
        return AnalystOutput(
            markdown=(
                f"# Analyst Report\n\n"
                f"Outcome: {outcome} after {final_world.turn} turns.\n\n"
                "The fixture/scripted report is deterministic because no Anthropic analyst call was configured.\n"
            )
        )

    analyst = Analyst(model=config.model)
    return await analyst.report(
        events=[event.model_dump(mode="json") for event in events],
        final_world=final_world,
    )

