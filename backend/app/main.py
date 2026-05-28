from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.events import encode_sse  # noqa: E402
from app.runs import orchestrate_run, store  # noqa: E402
from app.schemas.puzzle import RunConfig  # noqa: E402


app = FastAPI(title="Get Out")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/runs")
async def create_run(config: RunConfig) -> dict[str, str]:
    normalized = config.model_copy(update={"num_players": 3, "complexity": "small"})
    run_id = store.create_run(normalized)
    asyncio.create_task(orchestrate_run(run_id, normalized))
    return {"run_id": run_id}


@app.get("/runs")
async def list_runs() -> list[dict]:
    return store.list_runs()


@app.get("/runs/{run_id}")
async def get_run(run_id: str) -> dict:
    try:
        return store.get_run(run_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Run not found") from exc


@app.get("/runs/{run_id}/events")
async def run_events(
    run_id: str,
    last_seq: Annotated[int | None, Query()] = None,
) -> StreamingResponse:
    if not store.run_dir(run_id).exists():
        raise HTTPException(status_code=404, detail="Run not found")

    async def stream():
        queue = store.broadcaster.subscribe(run_id)
        max_seq = last_seq if last_seq is not None else -1
        try:
            replay = store.read_events(run_id, last_seq)
            for event in replay:
                max_seq = max(max_seq, event.seq)
                yield encode_sse(event)
            if replay and replay[-1].type == "run_completed":
                return

            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                except TimeoutError:
                    yield ": heartbeat\n\n"
                    continue
                if event.seq <= max_seq:
                    continue
                max_seq = event.seq
                yield encode_sse(event)
                if event.type == "run_completed":
                    return
        finally:
            store.broadcaster.unsubscribe(run_id, queue)

    return StreamingResponse(stream(), media_type="text/event-stream")
