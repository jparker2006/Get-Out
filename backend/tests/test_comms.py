from __future__ import annotations

from app.designer.pipeline import load_fixture_puzzle
from app.runtime.comms import build_player_context_messages
from app.runtime.referee import initial_world_state
from app.schemas.events import Event


def test_player_context_does_not_leak_excluded_dm() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p3_view = next(agent for agent in puzzle.agents if agent.agent_id == "p3")
    secret = "p1 and p2 private secret"
    events = [
        Event(
            run_id="test",
            seq=0,
            timestamp=1.0,
            type="agent_message_public",
            payload={"sender": "p1", "text": "public clue"},
        ),
        Event(
            run_id="test",
            seq=1,
            timestamp=2.0,
            type="agent_message_dm",
            payload={"sender": "p1", "recipient": "p2", "text": secret},
        ),
    ]

    messages = build_player_context_messages(
        agent_id="p3",
        view=p3_view,
        world=world,
        events=events,
        remaining_turns=10,
    )

    assert "public clue" in str(messages)
    assert secret not in str(messages)

