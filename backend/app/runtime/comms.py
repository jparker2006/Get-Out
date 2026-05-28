from __future__ import annotations

import json
from dataclasses import dataclass

from app.schemas.events import Event
from app.schemas.puzzle import AgentView, WorldState


ALWAYS_VISIBLE_PROPERTY_KEYS: frozenset[str] = frozenset(
    {"locked", "portable", "hidden", "held_by"}
)


@dataclass(frozen=True)
class ChatMessage:
    sender: str
    text: str
    recipient: str | None = None


def dm_channel(a: str, b: str) -> str:
    left, right = sorted([a, b])
    return f"{left}-{right}"


class MessageBus:
    def __init__(self) -> None:
        self.public: list[ChatMessage] = []
        self.dms: dict[str, list[ChatMessage]] = {}

    def send_public(self, sender: str, text: str) -> ChatMessage:
        message = ChatMessage(sender=sender, text=text)
        self.public.append(message)
        return message

    def send_dm(self, sender: str, recipient: str, text: str) -> ChatMessage:
        message = ChatMessage(sender=sender, recipient=recipient, text=text)
        self.dms.setdefault(dm_channel(sender, recipient), []).append(message)
        return message

    def visible_dms(self, agent_id: str) -> list[ChatMessage]:
        messages: list[ChatMessage] = []
        for channel, channel_messages in self.dms.items():
            participants = set(channel.split("-"))
            if agent_id in participants:
                messages.extend(channel_messages)
        return messages


def _compute_repeated_failure(own_results: list[dict[str, object]]) -> dict[str, object] | None:
    if not own_results:
        return None
    last = own_results[-1]
    if last.get("success") is not False:
        return None
    last_action = last.get("action") or {}
    if not isinstance(last_action, dict):
        return None

    def signature(payload: dict[str, object]) -> tuple[object, tuple, object] | None:
        action = payload.get("action") or {}
        if not isinstance(action, dict):
            return None
        return (
            action.get("verb"),
            tuple(action.get("targets") or []),
            payload.get("message"),
        )

    last_sig = signature(last)
    if last_sig is None:
        return None

    count = 1
    for prior in reversed(own_results[:-1]):
        if prior.get("success") is not False:
            break
        if signature(prior) != last_sig:
            break
        count += 1

    if count < 2:
        return None

    return {
        "count": count,
        "verb": last_action.get("verb"),
        "targets": list(last_action.get("targets") or []),
        "args": last_action.get("args") or {},
        "message": last.get("message"),
        "guidance": (
            f"Your last {count} attempts at this exact action all failed with the same "
            f"engine error. Do NOT repeat it. Diagnose the block (where is the target, "
            f"who holds it, is the door even in this room?) and pick a different action: "
            f"move to a different location, ask or DM a teammate, give/receive an object, "
            f"or examine something nearby."
        ),
    }


def build_player_context_messages(
    *,
    agent_id: str,
    view: AgentView,
    world: WorldState,
    events: list[Event],
    remaining_turns: int,
) -> list[dict[str, str]]:
    public_messages: list[dict[str, str]] = []
    dm_messages: list[dict[str, str]] = []
    own_results: list[dict[str, object]] = []
    teammate_actions: list[dict[str, object]] = []

    my_location = world.agent_locations.get(agent_id)

    for event in events:
        if event.type == "agent_message_public":
            public_messages.append(event.payload)
        elif event.type == "agent_message_dm":
            sender = event.payload.get("sender")
            recipient = event.payload.get("recipient")
            if sender == agent_id or recipient == agent_id:
                dm_messages.append(event.payload)
        elif event.type == "action_result":
            action = event.payload.get("action", {})
            if not isinstance(action, dict):
                continue
            other_actor = action.get("actor")
            if other_actor == agent_id:
                own_results.append(event.payload)
                continue
            if other_actor and world.agent_locations.get(str(other_actor)) == my_location:
                teammate_actions.append(
                    {
                        "actor": other_actor,
                        "verb": action.get("verb"),
                        "targets": action.get("targets", []),
                        "args": action.get("args", {}),
                        "success": event.payload.get("success"),
                        "message": event.payload.get("message"),
                    }
                )

    def _known_properties(object_id: str) -> dict[str, object]:
        props = world.objects[object_id].properties
        static_keys = {
            entry.split(":", 1)[0].strip()
            for entry in view.visible_object_properties.get(object_id, [])
        }
        revealed_keys = {
            item.split(".", 1)[1]
            for item in world.revealed_properties.get(agent_id, set())
            if "." in item and item.split(".", 1)[0] == object_id
        }
        result: dict[str, object] = {}
        for key in static_keys | revealed_keys:
            if key not in props:
                continue
            if key in revealed_keys or key in ALWAYS_VISIBLE_PROPERTY_KEYS:
                result[key] = props[key]
            else:
                result[key] = "<examine to reveal>"
        return result

    revealed_set = world.revealed_properties.get(agent_id, set())
    visible_object_ids: set[str] = set(view.visible_object_ids)
    for item in revealed_set:
        head = item.split(".", 1)[0] if "." in item else item
        if head in world.objects:
            visible_object_ids.add(head)

    visible_objects = []
    for object_id in sorted(visible_object_ids):
        if object_id not in world.objects:
            continue
        obj = world.objects[object_id]
        co_located = obj.location_id == my_location
        visible_objects.append(
            {
                "id": object_id,
                "name": obj.name,
                "description": obj.description,
                "location_id": obj.location_id,
                "co_located": co_located,
                "known_properties": _known_properties(object_id),
            }
        )

    visible_world = {
        "location": my_location,
        "agent_locations": dict(world.agent_locations),
        "visible_objects": visible_objects,
        "revealed_properties": sorted(revealed_set),
    }

    repeated_failure = _compute_repeated_failure(own_results)

    content: dict[str, object] = {
        "agent_id": agent_id,
        "remaining_turns": remaining_turns,
        "persistent_view": view.model_dump(mode="json"),
        "visible_world": visible_world,
        "public_chat": public_messages,
        "private_dms": dm_messages,
        "own_action_results": own_results,
        "teammate_actions": teammate_actions,
    }
    if repeated_failure is not None:
        content["repeated_failure"] = repeated_failure
    return [
        {
            "role": "user",
            "content": (
                "Choose one tool action for your next turn using only the information "
                "visible in this JSON context.\n"
                + json.dumps(content, sort_keys=True)
            ),
        }
    ]

