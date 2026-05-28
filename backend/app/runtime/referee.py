from __future__ import annotations

from collections.abc import Callable
from typing import Any

from app.schemas.puzzle import Action, ActionResult, AgentView, PuzzleSpec, WinCondition, WorldState


class RefereeError(ValueError):
    pass


VerbHandler = Callable[[Action], ActionResult]


def _normalize_code(value: Any) -> str | None:
    if value is None:
        return None
    return "".join(ch for ch in str(value) if ch.isalnum()).lower()


def _codes_match(provided: Any, expected: Any) -> bool:
    return _normalize_code(provided) == _normalize_code(expected)


def initial_world_state(puzzle: PuzzleSpec) -> WorldState:
    default_location = puzzle.locations[0].id
    return WorldState(
        objects={obj.id: obj.model_copy(deep=True) for obj in puzzle.objects},
        agent_locations={
            view.agent_id: view.starting_location or default_location
            for view in puzzle.agents
        },
        revealed_properties={view.agent_id: set() for view in puzzle.agents},
        turn=0,
        solved=False,
        history=[],
    )


class Referee:
    def __init__(self, puzzle: PuzzleSpec, world: WorldState | None = None) -> None:
        self.puzzle = puzzle
        self.world = world or initial_world_state(puzzle)
        self.agent_views: dict[str, AgentView] = {view.agent_id: view for view in puzzle.agents}
        self.location_ids = {location.id for location in puzzle.locations}
        self.handlers: dict[str, VerbHandler] = {
            "examine": self._handle_examine,
            "move": self._handle_move,
            "use": self._handle_use,
            "combine": self._handle_combine,
            "unlock": self._handle_unlock,
            "give": self._handle_give,
            "say": self._handle_say,
        }

    def apply(self, action: Action) -> ActionResult:
        try:
            self._validate_action(action)
            result = self.handlers[action.verb](action)
        except RefereeError as exc:
            result = ActionResult(action=action, success=False, message=str(exc), solved=self.world.solved)

        self.world.turn += 1
        self.world.solved = self._check_win_condition(self.puzzle.win_condition)
        result.solved = self.world.solved
        self.world.history.append(result)
        return result

    def _validate_action(self, action: Action) -> None:
        view = self.agent_views.get(action.actor)
        if view is None:
            raise RefereeError(f"Unknown actor: {action.actor}")
        if action.verb not in view.allowed_action_types:
            raise RefereeError(f"{action.actor} is not allowed to perform '{action.verb}'")
        if action.verb not in self.handlers:
            raise RefereeError(f"Unsupported verb: {action.verb}")

        for target in action.targets:
            if target in self.world.objects and not self._object_visible(action.actor, target):
                raise RefereeError(f"{action.actor} cannot see object '{target}'")
            if target in self.location_ids and not self._location_visible(action.actor, target):
                raise RefereeError(f"{action.actor} cannot see location '{target}'")
            if target not in self.world.objects and target not in self.location_ids:
                raise RefereeError(f"Unknown target: {target}")

    def _object_visible(self, actor: str, object_id: str) -> bool:
        view = self.agent_views[actor]
        revealed = self.world.revealed_properties.get(actor, set())
        if (
            object_id in view.visible_object_ids
            or object_id in revealed
            or any(item.startswith(f"{object_id}.") for item in revealed)
        ):
            return True
        obj = self.world.objects.get(object_id)
        if obj is None:
            return False
        holder = obj.properties.get("held_by")
        if isinstance(holder, str) and holder != actor:
            actor_loc = self.world.agent_locations.get(actor)
            holder_loc = self.world.agent_locations.get(holder)
            if actor_loc is not None and actor_loc == holder_loc:
                return True
        return False

    def _location_visible(self, actor: str, location_id: str) -> bool:
        return location_id in self.agent_views[actor].visible_location_ids

    def _handle_examine(self, action: Action) -> ActionResult:
        if len(action.targets) != 1:
            raise RefereeError("examine requires exactly one target")
        object_id = action.targets[0]
        if object_id not in self.world.objects:
            raise RefereeError("examine target must be an object")
        obj = self.world.objects[object_id]
        actor_location = self.world.agent_locations.get(action.actor)
        if actor_location is None or obj.location_id != actor_location:
            raise RefereeError(f"{object_id} is not in the actor's current location")

        visible_keys = self.agent_views[action.actor].visible_object_properties.get(object_id, [])
        revealed = {f"{object_id}.{key}" for key in visible_keys}
        self.world.revealed_properties.setdefault(action.actor, set()).update(revealed)
        details = {
            key: self.world.objects[object_id].properties.get(key)
            for key in visible_keys
            if key in self.world.objects[object_id].properties
        }
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} examined {object_id}.",
            revealed={action.actor: sorted(revealed)},
            changes={"examined": object_id, "details": details},
        )

    def _handle_move(self, action: Action) -> ActionResult:
        if len(action.targets) == 2 and action.targets[0] in self.world.objects:
            return self._move_object(action)
        if len(action.targets) == 1 and action.targets[0] in self.world.objects:
            return self._pick_up_object(action)
        if len(action.targets) != 1:
            raise RefereeError("move requires a location target, or object plus location")
        destination = action.targets[0]
        if destination not in self.location_ids:
            raise RefereeError("move target must be a location")
        current = self.world.agent_locations[action.actor]
        location = next(item for item in self.puzzle.locations if item.id == current)
        if destination != current and destination not in location.connections:
            raise RefereeError(f"{destination} is not connected to {current}")

        self.world.agent_locations[action.actor] = destination
        carried: list[str] = []
        for obj in self.world.objects.values():
            if obj.properties.get("held_by") == action.actor:
                obj.location_id = destination
                carried.append(obj.id)
        changes: dict[str, Any] = {"agent_locations": {action.actor: destination}}
        if carried:
            changes["objects"] = {
                cid: self.world.objects[cid].model_dump(mode="json") for cid in carried
            }
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} moved to {destination}.",
            changes=changes,
        )

    def _can_access_object(self, actor: str, obj: Any) -> bool:
        holder = obj.properties.get("held_by")
        if holder == actor:
            return True
        if holder is None and obj.location_id == self.world.agent_locations[actor]:
            return True
        return False

    def _pick_up_object(self, action: Action) -> ActionResult:
        object_id = action.targets[0]
        obj = self.world.objects[object_id]
        if obj.properties.get("hidden") is True:
            raise RefereeError(f"{object_id} has not been recovered yet")
        if not self._can_access_object(action.actor, obj):
            raise RefereeError("The object is not in the actor's current location")
        if obj.properties.get("portable") is False:
            raise RefereeError("The object cannot be moved")
        obj.properties["held_by"] = action.actor
        obj.location_id = self.world.agent_locations[action.actor]
        markers = {object_id}
        markers.update(f"{object_id}.{key}" for key in obj.properties)
        self.world.revealed_properties.setdefault(action.actor, set()).update(markers)
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} picked up {object_id}.",
            changes={"objects": {object_id: obj.model_dump(mode="json")}},
            revealed={action.actor: sorted(markers)},
        )

    def _move_object(self, action: Action) -> ActionResult:
        object_id, destination = action.targets
        if destination not in self.location_ids:
            raise RefereeError("object move destination must be a location")
        obj = self.world.objects[object_id]
        if obj.properties.get("hidden") is True:
            raise RefereeError(f"{object_id} has not been recovered yet")
        if not self._can_access_object(action.actor, obj):
            raise RefereeError("The object is not in the actor's current location")
        if obj.properties.get("portable") is False:
            raise RefereeError("The object cannot be moved")
        obj.location_id = destination
        obj.properties.pop("held_by", None)
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} moved {object_id} to {destination}.",
            changes={"objects": {object_id: obj.model_dump(mode="json")}},
        )

    def _handle_use(self, action: Action) -> ActionResult:
        if len(action.targets) != 2:
            raise RefereeError("use requires exactly two object targets")
        tool_id, target_id = action.targets
        tool = self.world.objects[tool_id]
        target = self.world.objects[target_id]
        if tool.properties.get("hidden") is True:
            raise RefereeError(f"{tool_id} has not been recovered yet")
        if not self._can_access_object(action.actor, tool):
            raise RefereeError(f"{tool_id} is not in the actor's possession or current location")
        if not self._can_access_object(action.actor, target):
            raise RefereeError(f"{target_id} is not in the actor's current location")

        required_object = target.properties.get("requires_object")
        required_key = target.properties.get("requires_key")
        has_object_requirement = required_object is not None or required_key is not None
        if has_object_requirement:
            target_accepts_tool = required_object == tool_id or required_key == tool_id
        else:
            target_accepts_tool = tool.properties.get("opens") == target_id
        target_has_strict_requirement = has_object_requirement or "code" in target.properties
        if target_accepts_tool:
            expected_code = target.properties.get("code")
            if expected_code is not None and not _codes_match(action.args.get("code"), expected_code):
                raise RefereeError(f"{target_id} code is incorrect")
            target.properties["locked"] = False
            return ActionResult(
                action=action,
                success=True,
                message=f"{action.actor} used {tool_id} on {target_id}.",
                changes={"objects": {target_id: target.model_dump(mode="json")}},
            )

        if target.properties.get("locked") is True and not target_has_strict_requirement:
            target.properties["locked"] = False
            return ActionResult(
                action=action,
                success=True,
                message=f"{action.actor} used {tool_id} on {target_id}.",
                changes={"objects": {target_id: target.model_dump(mode="json")}},
            )

        reveal_id = target.properties.get("use_reveals")
        if reveal_id and target.properties.get("activated_by") == tool_id:
            target.properties["activated"] = True
            changes = {"objects": {target_id: target.model_dump(mode="json")}}
            revealed: dict[str, list[str]] = {}
            if isinstance(reveal_id, str) and reveal_id in self.world.objects:
                revealed_obj = self.world.objects[reveal_id]
                revealed_obj.properties["hidden"] = False
                markers = {reveal_id}
                markers.update(f"{reveal_id}.{key}" for key in revealed_obj.properties)
                self.world.revealed_properties.setdefault(action.actor, set()).update(markers)
                revealed[action.actor] = sorted(markers)
                changes["objects"][reveal_id] = revealed_obj.model_dump(mode="json")
            return ActionResult(
                action=action,
                success=True,
                message=f"{action.actor} activated {target_id} with {tool_id}.",
                changes=changes,
                revealed=revealed,
            )

        raise RefereeError("Those objects cannot be used together")

    def _handle_combine(self, action: Action) -> ActionResult:
        if len(action.targets) < 2:
            raise RefereeError("combine requires at least two object targets")
        for target in action.targets:
            if target not in self.world.objects:
                raise RefereeError("combine targets must be objects")
            obj = self.world.objects[target]
            if obj.properties.get("hidden") is True:
                raise RefereeError(f"{target} has not been recovered yet")
            if not self._can_access_object(action.actor, obj):
                raise RefereeError(
                    f"combine target '{target}' is not in the actor's possession or current location"
                )

        first = self.world.objects[action.targets[0]]
        product_id = action.args.get("creates")
        if not isinstance(product_id, str):
            for target in action.targets:
                candidate = self.world.objects[target].properties.get("creates")
                if isinstance(candidate, str):
                    product_id = candidate
                    break

        changes: dict[str, Any] = {"objects": {}}
        revealed: dict[str, list[str]] = {}
        if isinstance(product_id, str) and product_id in self.world.objects:
            product = self.world.objects[product_id]
            product.properties["hidden"] = False
            product.location_id = self.world.agent_locations[action.actor]
            if product.properties.get("portable") is not False:
                product.properties["held_by"] = action.actor
            markers = {product_id}
            markers.update(f"{product_id}.{key}" for key in product.properties)
            self.world.revealed_properties.setdefault(action.actor, set()).update(markers)
            revealed[action.actor] = sorted(markers)
            changes["objects"][product_id] = product.model_dump(mode="json")

        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} combined {', '.join(action.targets)}.",
            changes=changes if changes["objects"] else {"objects": {first.id: first.model_dump(mode="json")}},
            revealed=revealed,
        )

    def _handle_unlock(self, action: Action) -> ActionResult:
        locked_targets = [
            self.world.objects[target]
            for target in action.targets
            if target in self.world.objects and self.world.objects[target].properties.get("locked") is True
        ]
        if not locked_targets:
            raise RefereeError("No locked object target was provided")
        target = locked_targets[0]
        required_object = target.properties.get("requires_object")
        if isinstance(required_object, str):
            raise RefereeError(
                f"{target.id} cannot be unlocked — it has requires_object='{required_object}' "
                f"and must be opened with `use [{required_object}, {target.id}]`"
            )
        required_key = target.properties.get("requires_key")
        if isinstance(required_key, str) and required_key not in action.targets:
            raise RefereeError(f"{target.id} requires {required_key}")
        expected_code = target.properties.get("code")
        if expected_code is not None and not _codes_match(action.args.get("code"), expected_code):
            raise RefereeError(f"{target.id} code is incorrect")
        target.properties["locked"] = False

        contained_id = target.properties.get("contains")
        revealed: dict[str, list[str]] = {}
        changes: dict[str, Any] = {"objects": {target.id: target.model_dump(mode="json")}}
        if isinstance(contained_id, str) and contained_id in self.world.objects:
            contained = self.world.objects[contained_id]
            contained.properties["hidden"] = False
            markers = {contained_id}
            markers.update(f"{contained_id}.{key}" for key in contained.properties)
            self.world.revealed_properties.setdefault(action.actor, set()).update(markers)
            revealed[action.actor] = sorted(markers)
            changes["objects"][contained_id] = contained.model_dump(mode="json")

        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} unlocked {target.id}.",
            changes=changes,
            revealed=revealed,
        )

    def _handle_give(self, action: Action) -> ActionResult:
        if len(action.targets) != 1:
            raise RefereeError("give requires exactly one object target")
        recipient = action.args.get("recipient")
        if not isinstance(recipient, str) or recipient not in self.agent_views:
            raise RefereeError("give requires a valid recipient")
        object_id = action.targets[0]
        obj = self.world.objects[object_id]
        if obj.properties.get("hidden") is True:
            raise RefereeError(f"{object_id} has not been recovered yet")
        actor_location = self.world.agent_locations[action.actor]
        recipient_location = self.world.agent_locations[recipient]
        if actor_location != recipient_location:
            raise RefereeError("Actors must be in the same location to give an object")
        if not self._can_access_object(action.actor, obj):
            raise RefereeError("The object is not in the actor's current location")

        obj.location_id = recipient_location
        obj.properties["held_by"] = recipient
        markers = {object_id}
        markers.update(f"{object_id}.{key}" for key in obj.properties)
        self.world.revealed_properties.setdefault(recipient, set()).update(markers)
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} gave {object_id} to {recipient}.",
            changes={"objects": {object_id: obj.model_dump(mode="json")}},
            revealed={recipient: sorted(markers)},
        )

    def _handle_say(self, action: Action) -> ActionResult:
        text = action.args.get("text", "")
        if not isinstance(text, str) or not text.strip():
            raise RefereeError("say requires non-empty text")
        return ActionResult(
            action=action,
            success=True,
            message=f"{action.actor} said: {text}",
            changes={"message": text},
        )

    def _check_win_condition(self, condition: WinCondition) -> bool:
        if condition.type == "object_property":
            object_id = condition.spec.get("object_id")
            key = condition.spec.get("property")
            expected = condition.spec.get("equals")
            if not isinstance(object_id, str) or not isinstance(key, str):
                return False
            obj = self.world.objects.get(object_id)
            return obj is not None and obj.properties.get(key) == expected

        if condition.type == "object_in_location":
            object_id = condition.spec.get("object_id")
            location_id = condition.spec.get("location_id")
            obj = self.world.objects.get(str(object_id))
            return obj is not None and obj.location_id == location_id

        if condition.type == "compound":
            subconditions = condition.spec.get("all", [])
            return all(
                self._check_win_condition(WinCondition.model_validate(item))
                for item in subconditions
            )

        return False
