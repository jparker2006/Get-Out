from __future__ import annotations

from app.agents.adversary import Adversary
from app.schemas.puzzle import (
    Action,
    AgentView,
    Location,
    Object,
    PuzzleMetadata,
    PuzzleSpec,
    WinCondition,
)


def _base_puzzle_with_hidden_keycard() -> PuzzleSpec:
    return PuzzleSpec(
        objects=[
            Object(id="half_a", name="Half A", properties={"portable": True, "creates": "keycard"}, location_id="room_a", description="A"),
            Object(id="half_b", name="Half B", properties={"portable": True}, location_id="room_b", description="B"),
            Object(id="keycard", name="Keycard", properties={"portable": True, "hidden": True}, location_id="room_a", description="A keycard"),
            Object(id="door", name="Door", properties={"locked": True, "requires_object": "keycard"}, location_id="room_c", description="Door"),
            Object(id="herring", name="Paper", properties={}, location_id="room_a", description="Paper"),
        ],
        locations=[
            Location(id="room_a", name="A", description="A", connections=["room_b", "room_c"]),
            Location(id="room_b", name="B", description="B", connections=["room_a"]),
            Location(id="room_c", name="C", description="C", connections=["room_a"]),
        ],
        win_condition=WinCondition(type="object_property", spec={"object_id": "door", "property": "locked", "equals": False}),
        agents=[
            AgentView(
                agent_id="p1",
                visible_object_ids=["half_a"],
                visible_object_properties={"half_a": ["portable", "creates"]},
                visible_location_ids=["room_a", "room_b", "room_c"],
                allowed_action_types=["say", "move", "combine", "give"],
                starting_location="room_a",
            ),
            AgentView(
                agent_id="p2",
                visible_object_ids=["half_b"],
                visible_object_properties={"half_b": ["portable"]},
                visible_location_ids=["room_b", "room_a"],
                allowed_action_types=["say", "move", "give"],
                starting_location="room_b",
            ),
            AgentView(
                agent_id="p3",
                visible_object_ids=["door"],
                visible_object_properties={"door": ["locked", "requires_object"]},
                visible_location_ids=["room_c", "room_a"],
                allowed_action_types=["say", "use"],
                starting_location="room_c",
            ),
        ],
        solution_path=[
            Action(actor="p2", verb="move", targets=["half_b"]),
            Action(actor="p2", verb="move", targets=["room_a"]),
            Action(actor="p2", verb="give", targets=["half_b"], args={"recipient": "p1"}),
            Action(actor="p1", verb="combine", targets=["half_a", "half_b"], args={"creates": "keycard"}),
            Action(actor="p1", verb="move", targets=["room_c"]),
            Action(actor="p1", verb="give", targets=["keycard"], args={"recipient": "p3"}),
            Action(actor="p3", verb="use", targets=["keycard", "door"]),
        ],
        metadata=PuzzleMetadata(title="Hidden leak test", summary="Test"),
    )


def test_adversary_passes_when_hidden_product_is_not_in_visibility() -> None:
    puzzle = _base_puzzle_with_hidden_keycard()
    report = Adversary().validate(puzzle)
    assert report.verdict == "pass", report.diagnostics


def test_adversary_rejects_hidden_object_leaked_in_visible_object_ids() -> None:
    """Regression for the Dead Signal anti-pattern: the editor added the hidden
    keycard combine product to p1's visible_object_ids, which caused p1 to see
    the object in their context and waste a turn trying to pick it up before
    combine had created it.
    """
    puzzle = _base_puzzle_with_hidden_keycard()
    leaked_agents = [
        view.model_copy(update={"visible_object_ids": [*view.visible_object_ids, "keycard"]})
        if view.agent_id == "p1"
        else view
        for view in puzzle.agents
    ]
    puzzle = puzzle.model_copy(update={"agents": leaked_agents})

    report = Adversary().validate(puzzle)

    assert report.verdict == "fail"
    assert any("keycard" in d and "p1" in d for d in report.diagnostics), report.diagnostics
