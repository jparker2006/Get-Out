from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from collections.abc import AsyncIterator

from app.schemas.events import Event


CRITICAL_EVENT_TYPES = {
    "puzzle_solved",
    "puzzle_failed",
    "analyst_report",
    "run_completed",
    "error",
}


class EventBroadcaster:
    def __init__(self, queue_size: int = 200) -> None:
        self.queue_size = queue_size
        self._queues: dict[str, set[asyncio.Queue[Event]]] = defaultdict(set)

    def subscribe(self, run_id: str) -> asyncio.Queue[Event]:
        queue: asyncio.Queue[Event] = asyncio.Queue(maxsize=self.queue_size)
        self._queues[run_id].add(queue)
        return queue

    def unsubscribe(self, run_id: str, queue: asyncio.Queue[Event]) -> None:
        queues = self._queues.get(run_id)
        if not queues:
            return
        queues.discard(queue)
        if not queues:
            self._queues.pop(run_id, None)

    async def publish(self, event: Event) -> None:
        queues = list(self._queues.get(event.run_id, set()))
        for queue in queues:
            if queue.full() and event.type not in CRITICAL_EVENT_TYPES:
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            await queue.put(event)


def encode_sse(event: Event) -> str:
    return f"data: {event.model_dump_json()}\n\n"


async def heartbeat_stream() -> AsyncIterator[str]:
    while True:
        await asyncio.sleep(15)
        yield ": heartbeat\n\n"


def event_from_jsonl(line: str) -> Event:
    return Event.model_validate(json.loads(line))

