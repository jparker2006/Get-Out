from __future__ import annotations

import json

from app.designer.pipeline import load_fixture_puzzle
from app.runtime.comms import build_player_context_messages
from app.runtime.referee import Referee, initial_world_state
from app.schemas.events import Event
from app.schemas.puzzle import Action


def _payload(messages: list[dict[str, str]]) -> dict:
    return json.loads(messages[0]["content"].split("\n", 1)[1])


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


def test_examine_only_property_values_are_hidden_until_examined() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p2_view = next(agent for agent in puzzle.agents if agent.agent_id == "p2")
    chest_code = str(puzzle.objects[next(i for i, o in enumerate(puzzle.objects) if o.id == "old_chest")].properties["code"])

    messages_before = build_player_context_messages(
        agent_id="p2",
        view=p2_view,
        world=world,
        events=[],
        remaining_turns=10,
    )
    payload_before = json.loads(messages_before[0]["content"].split("\n", 1)[1])
    chest_before = next(o for o in payload_before["visible_world"]["visible_objects"] if o["id"] == "old_chest")

    assert chest_before["known_properties"]["code"] == "<examine to reveal>"
    assert chest_before["known_properties"]["locked"] is True
    assert chest_code not in messages_before[0]["content"]

    referee = Referee(puzzle, world)
    # examine now requires co-location; p2 starts in foyer, old_chest is in library.
    referee.apply(Action(actor="p2", verb="move", targets=["library"], args={}))
    referee.apply(Action(actor="p2", verb="examine", targets=["old_chest"], args={}))

    messages_after = build_player_context_messages(
        agent_id="p2",
        view=p2_view,
        world=referee.world,
        events=[],
        remaining_turns=10,
    )
    payload_after = json.loads(messages_after[0]["content"].split("\n", 1)[1])
    chest_after = next(o for o in payload_after["visible_world"]["visible_objects"] if o["id"] == "old_chest")

    assert chest_after["known_properties"]["code"] == chest_code


def test_visible_objects_include_location_and_co_located_flag() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p1_view = next(agent for agent in puzzle.agents if agent.agent_id == "p1")

    payload = _payload(
        build_player_context_messages(
            agent_id="p1",
            view=p1_view,
            world=world,
            events=[],
            remaining_turns=10,
        )
    )
    by_id = {obj["id"]: obj for obj in payload["visible_world"]["visible_objects"]}

    assert by_id["brass_key"]["location_id"] == "foyer"
    assert by_id["brass_key"]["co_located"] is True
    assert by_id["exit_door"]["location_id"] == "library"
    assert by_id["exit_door"]["co_located"] is False


def test_visible_objects_include_revealed_but_not_static_ids() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p2_view = next(agent for agent in puzzle.agents if agent.agent_id == "p2")

    # p2's static visible_object_ids = [portrait, old_chest]; brass_key is NOT static.
    # Simulate receiving brass_key via give (which adds it to revealed).
    world.revealed_properties["p2"].update({"brass_key", "brass_key.portable", "brass_key.held_by"})
    world.objects["brass_key"].properties["held_by"] = "p2"

    payload = _payload(
        build_player_context_messages(
            agent_id="p2",
            view=p2_view,
            world=world,
            events=[],
            remaining_turns=10,
        )
    )
    by_id = {obj["id"]: obj for obj in payload["visible_world"]["visible_objects"]}

    assert "brass_key" in by_id, "revealed object should appear in visible_objects even if not in static visible_object_ids"
    assert by_id["brass_key"]["known_properties"]["held_by"] == "p2"


def test_repeated_failure_summary_surfaces_after_two_identical_failures() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p1_view = next(agent for agent in puzzle.agents if agent.agent_id == "p1")

    def failed_use_event(seq: int) -> Event:
        return Event(
            run_id="test",
            seq=seq,
            timestamp=float(seq),
            type="action_result",
            payload={
                "action": {"actor": "p1", "verb": "use", "targets": ["brass_key", "exit_door"], "args": {}},
                "success": False,
                "message": "exit_door is not in the actor's current location",
                "changes": {},
                "revealed": {},
                "solved": False,
            },
        )

    events = [failed_use_event(i) for i in range(3)]

    payload = _payload(
        build_player_context_messages(
            agent_id="p1",
            view=p1_view,
            world=world,
            events=events,
            remaining_turns=10,
        )
    )

    assert "repeated_failure" in payload
    rf = payload["repeated_failure"]
    assert rf["count"] == 3
    assert rf["verb"] == "use"
    assert rf["targets"] == ["brass_key", "exit_door"]
    assert "not in the actor's current location" in rf["message"]


def test_repeated_failure_summary_absent_when_only_one_failure() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p1_view = next(agent for agent in puzzle.agents if agent.agent_id == "p1")

    events = [
        Event(
            run_id="test",
            seq=0,
            timestamp=0.0,
            type="action_result",
            payload={
                "action": {"actor": "p1", "verb": "use", "targets": ["brass_key", "exit_door"], "args": {}},
                "success": False,
                "message": "exit_door is not in the actor's current location",
                "changes": {},
                "revealed": {},
                "solved": False,
            },
        ),
    ]

    payload = _payload(
        build_player_context_messages(
            agent_id="p1",
            view=p1_view,
            world=world,
            events=events,
            remaining_turns=10,
        )
    )

    assert "repeated_failure" not in payload


def test_repeated_failure_summary_resets_after_successful_action() -> None:
    puzzle = load_fixture_puzzle()
    world = initial_world_state(puzzle)
    p1_view = next(agent for agent in puzzle.agents if agent.agent_id == "p1")

    failed_action = {"actor": "p1", "verb": "use", "targets": ["brass_key", "exit_door"], "args": {}}
    events = [
        Event(
            run_id="test",
            seq=0,
            timestamp=0.0,
            type="action_result",
            payload={
                "action": failed_action,
                "success": False,
                "message": "exit_door is not in the actor's current location",
                "changes": {},
                "revealed": {},
                "solved": False,
            },
        ),
        Event(
            run_id="test",
            seq=1,
            timestamp=1.0,
            type="action_result",
            payload={
                "action": {"actor": "p1", "verb": "move", "targets": ["library"], "args": {}},
                "success": True,
                "message": "p1 moved to library.",
                "changes": {},
                "revealed": {},
                "solved": False,
            },
        ),
        Event(
            run_id="test",
            seq=2,
            timestamp=2.0,
            type="action_result",
            payload={
                "action": failed_action,
                "success": False,
                "message": "exit_door is not in the actor's current location",
                "changes": {},
                "revealed": {},
                "solved": False,
            },
        ),
    ]

    payload = _payload(
        build_player_context_messages(
            agent_id="p1",
            view=p1_view,
            world=world,
            events=events,
            remaining_turns=10,
        )
    )

    assert "repeated_failure" not in payload, "a successful action between failures should reset the streak"
