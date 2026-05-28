from __future__ import annotations

import json
from dataclasses import dataclass

from app.schemas.events import Event
from app.schemas.puzzle import AgentView, WorldState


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
            if isinstance(action, dict) and action.get("actor") == agent_id:
                own_results.append(event.payload)

    visible_world = {
        "location": world.agent_locations.get(agent_id),
        "visible_objects": [
            {
                "id": object_id,
                "name": world.objects[object_id].name,
                "description": world.objects[object_id].description,
                "known_properties": {
                    key: world.objects[object_id].properties.get(key)
                    for key in view.visible_object_properties.get(object_id, [])
                    if key in world.objects[object_id].properties
                },
            }
            for object_id in view.visible_object_ids
            if object_id in world.objects
        ],
        "revealed_properties": sorted(world.revealed_properties.get(agent_id, set())),
    }

    content = {
        "agent_id": agent_id,
        "remaining_turns": remaining_turns,
        "persistent_view": view.model_dump(mode="json"),
        "visible_world": visible_world,
        "public_chat": public_messages,
        "private_dms": dm_messages,
        "own_action_results": own_results,
    }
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

