from __future__ import annotations

from app.designer.pipeline import load_fixture_puzzle
from app.runtime.referee import Referee
from app.schemas.puzzle import Action, AgentView, Location, Object, PuzzleMetadata, PuzzleSpec, WinCondition
from pydantic import ValidationError


def test_canonical_solution_path_solves_fixture() -> None:
    puzzle = load_fixture_puzzle()
    referee = Referee(puzzle)

    for action in puzzle.solution_path:
        result = referee.apply(action)
        assert result.success, result.message

    assert referee.world.solved is True
    assert referee.world.objects["exit_door"].properties["locked"] is False


def test_referee_rejects_disallowed_verb() -> None:
    puzzle = load_fixture_puzzle()
    referee = Referee(puzzle)
    action = puzzle.solution_path[-1].model_copy(update={"actor": "p1"})

    result = referee.apply(action)

    assert result.success is False
    assert "not allowed" in result.message


def test_combine_reveals_created_product() -> None:
    puzzle = PuzzleSpec(
        objects=[
            Object(id="half_a", name="Half A", properties={"portable": True, "creates": "full_key"}, location_id="room", description="A"),
            Object(id="half_b", name="Half B", properties={"portable": True}, location_id="room", description="B"),
            Object(id="full_key", name="Full Key", properties={"hidden": True, "portable": True}, location_id="room", description="Full"),
            Object(id="door", name="Door", properties={"locked": True, "requires_object": "full_key"}, location_id="room", description="Door"),
            Object(id="red_herring", name="Paper", properties={}, location_id="room", description="Paper"),
        ],
        locations=[
            Location(id="room", name="Room", description="Room", connections=["hall"]),
            Location(id="hall", name="Hall", description="Hall", connections=["room"]),
        ],
        win_condition=WinCondition(type="object_property", spec={"object_id": "door", "property": "locked", "equals": False}),
        agents=[
            AgentView(
                agent_id="p1",
                visible_object_ids=["half_a", "half_b", "door"],
                visible_object_properties={"half_a": ["portable", "creates"], "half_b": ["portable"], "door": ["locked", "requires_object"]},
                visible_location_ids=["room", "hall"],
                allowed_action_types=["combine", "say", "use"],
            ),
            AgentView(agent_id="p2", visible_location_ids=["room", "hall"], allowed_action_types=["say", "wait"]),
            AgentView(agent_id="p3", visible_location_ids=["room", "hall"], allowed_action_types=["say", "wait"]),
        ],
        solution_path=[
            Action(actor="p1", verb="combine", targets=["half_a", "half_b"], args={"creates": "full_key"}),
            Action(actor="p1", verb="use", targets=["full_key", "door"]),
        ],
        metadata=PuzzleMetadata(title="Combine Test", summary="Combine test"),
    )
    referee = Referee(puzzle)

    combine = referee.apply(puzzle.solution_path[0])
    use = referee.apply(puzzle.solution_path[1])

    assert combine.success is True
    assert "full_key" in referee.world.revealed_properties["p1"]
    assert referee.world.objects["full_key"].properties["hidden"] is False
    assert use.success is True
    assert referee.world.solved is True


def test_use_accepts_tool_opens_property() -> None:
    puzzle = load_fixture_puzzle()
    key = next(obj for obj in puzzle.objects if obj.id == "brass_key").model_copy(
        update={"properties": {"portable": True, "opens": "exit_door"}}
    )
    door = next(obj for obj in puzzle.objects if obj.id == "exit_door").model_copy(
        update={"properties": {"locked": True}}
    )
    puzzle = puzzle.model_copy(
        update={
            "objects": [key if obj.id == "brass_key" else door if obj.id == "exit_door" else obj for obj in puzzle.objects],
            "solution_path": [Action(actor="p3", verb="use", targets=["brass_key", "exit_door"])],
        }
    )
    referee = Referee(puzzle)
    referee.world.agent_locations["p3"] = "library"
    referee.world.objects["brass_key"].location_id = "library"
    referee.world.revealed_properties["p3"].add("brass_key")

    result = referee.apply(puzzle.solution_path[0])

    assert result.success is True
    assert referee.world.objects["exit_door"].properties["locked"] is False
    assert referee.world.solved is True


def test_move_single_object_picks_it_up_and_reveals_properties() -> None:
    puzzle = load_fixture_puzzle()
    action = Action(actor="p1", verb="move", targets=["brass_key"])
    referee = Referee(puzzle)

    result = referee.apply(action)

    assert result.success is True
    assert "brass_key" in referee.world.revealed_properties["p1"]
    assert "brass_key.opens" in referee.world.revealed_properties["p1"]


def test_action_rejects_unsupported_verb() -> None:
    try:
        Action(actor="p1", verb="pick_up", targets=["brass_key"])  # type: ignore[arg-type]
    except ValidationError as exc:
        assert "Input should be" in str(exc)
    else:
        raise AssertionError("unsupported verb should fail schema validation")


def test_examine_requires_co_location() -> None:
    """examine must fail if the actor is not in the same room as the target.

    Without this check, agents can examine objects across the map and infer
    properties (e.g., 'requires_object': X) that build a false belief the
    target is reachable from their current room.
    """
    puzzle = load_fixture_puzzle()
    referee = Referee(puzzle)
    # p1 starts in foyer; exit_door is in library — should fail.
    cross_room = Action(actor="p1", verb="examine", targets=["exit_door"])
    result = referee.apply(cross_room)
    assert result.success is False
    assert "not in the actor's current location" in result.message

    # After moving to the same room, examine succeeds.
    referee.apply(Action(actor="p1", verb="move", targets=["library"]))
    same_room = Action(actor="p1", verb="examine", targets=["exit_door"])
    result = referee.apply(same_room)
    assert result.success is True


def test_unlock_cannot_bypass_requires_object_use_target() -> None:
    """unlock must NOT satisfy a target whose locking mechanism is requires_object.

    Regression for the Cold Silence bypass: blast_door had requires_object=keycard,
    intended for a use-action finale by p3. p2 (with unlock permission) instead did
    `unlock [blast_door, keycard]` and won — the engine accepted unlock because
    _handle_unlock ignored requires_object entirely. This collapsed the designed
    p2→p3 hand-off and let p2 solo-finish the puzzle.
    """
    puzzle = load_fixture_puzzle()
    # Take an exit_door-like target (requires_object: exit_pass) and try to unlock it.
    referee = Referee(puzzle)
    referee.world.agent_locations["p3"] = "library"
    referee.world.objects["exit_pass"].properties["hidden"] = False
    referee.world.objects["exit_pass"].location_id = "library"
    referee.world.revealed_properties["p3"].add("exit_pass")

    bypass = Action(actor="p3", verb="unlock", targets=["exit_door", "exit_pass"])
    result = referee.apply(bypass)

    assert result.success is False
    assert "requires_object" in result.message
    assert referee.world.objects["exit_door"].properties["locked"] is True


def test_use_opens_cannot_bypass_requires_object() -> None:
    """A tool's `opens: <target>` property must NOT satisfy a `use` when the target
    has a strict `requires_object` that names a different tool.

    Regression for the Bunker Breakout shortcut: security_terminal had
    opens=exit_door and exit_door had requires_object=keycard. Under the old OR
    logic, `use security_terminal exit_door` would flip locked=False even though
    the keycard had never been assembled, bypassing the entire cooperative chain.
    """
    puzzle = load_fixture_puzzle()
    # Set up: brass_key claims it opens exit_door, but exit_door requires exit_pass.
    # The intent is that exit_pass is the only valid tool.
    wrong_tool = next(obj for obj in puzzle.objects if obj.id == "brass_key").model_copy(
        update={"properties": {"portable": True, "opens": "exit_door"}}
    )
    door = next(obj for obj in puzzle.objects if obj.id == "exit_door")  # keeps requires_object: exit_pass
    puzzle = puzzle.model_copy(
        update={
            "objects": [wrong_tool if obj.id == "brass_key" else obj for obj in puzzle.objects],
            "solution_path": [Action(actor="p3", verb="use", targets=["brass_key", "exit_door"])],
        }
    )
    referee = Referee(puzzle)
    referee.world.agent_locations["p3"] = "library"
    referee.world.objects["brass_key"].location_id = "library"
    referee.world.revealed_properties["p3"].add("brass_key")

    result = referee.apply(puzzle.solution_path[0])

    assert result.success is False
    assert referee.world.objects[door.id].properties["locked"] is True


def test_held_item_visible_to_co_located_teammate() -> None:
    """An object held by a teammate in the same room should be visible to other agents in that room,
    even when it is not in the actor's static visible_object_ids and not in their revealed_properties.

    Without this, a co-located teammate cannot combine/use/give-target an item another agent is holding
    even though the engine could otherwise resolve the action; the agent sees a confusing
    'cannot see object X' error instead of the real precondition failure.
    """
    puzzle = load_fixture_puzzle()
    referee = Referee(puzzle)
    # p2's static visible_object_ids = [portrait, old_chest] — brass_key is NOT in it.
    referee.world.agent_locations["p2"] = "library"
    referee.world.agent_locations["p3"] = "library"
    referee.world.objects["brass_key"].properties["held_by"] = "p3"
    referee.world.objects["brass_key"].location_id = "library"

    assert referee._object_visible("p2", "brass_key") is True

    # When p2 is not co-located with the holder, the held item is NOT visible.
    referee.world.agent_locations["p2"] = "foyer"
    assert referee._object_visible("p2", "brass_key") is False


def test_use_unlocks_locked_target_without_strict_requirement() -> None:
    puzzle = load_fixture_puzzle()
    keycard = next(obj for obj in puzzle.objects if obj.id == "brass_key").model_copy(update={"id": "keycard", "name": "Keycard"})
    door = next(obj for obj in puzzle.objects if obj.id == "exit_door").model_copy(update={"properties": {"locked": True}})
    puzzle = puzzle.model_copy(
        update={
            "objects": [keycard if obj.id == "brass_key" else door if obj.id == "exit_door" else obj for obj in puzzle.objects],
            "win_condition": WinCondition(type="object_property", spec={"object_id": "exit_door", "property": "locked", "equals": False}),
            "solution_path": [Action(actor="p3", verb="use", targets=["keycard", "exit_door"])],
        }
    )
    referee = Referee(puzzle)
    referee.world.agent_locations["p3"] = "library"
    referee.world.objects["keycard"].location_id = "library"
    referee.world.revealed_properties["p3"].add("keycard")

    result = referee.apply(puzzle.solution_path[0])

    assert result.success is True
    assert referee.world.objects["exit_door"].properties["locked"] is False
    assert referee.world.solved is True
