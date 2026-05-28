from __future__ import annotations

import os
from collections.abc import Awaitable, Callable
from typing import Any

from app.agents.player import Player
from app.runtime.comms import MessageBus, build_player_context_messages
from app.runtime.referee import Referee
from app.schemas.events import Event
from app.schemas.puzzle import Action, PlayerDecision, PuzzleSpec, RunConfig, WorldState


EmitEvent = Callable[[str, dict[str, Any]], Awaitable[Event]]


async def run_turn_loop(
    *,
    puzzle: PuzzleSpec,
    config: RunConfig,
    emit: EmitEvent,
    events: list[Event],
) -> WorldState:
    referee = Referee(puzzle)
    bus = MessageBus()
    player_ids = [view.agent_id for view in puzzle.agents]
    use_scripted = os.getenv("GET_OUT_SCRIPTED_RUNTIME") == "1" or config.model == "fixture"
    players = {} if use_scripted else {agent_id: Player(agent_id=agent_id, model=config.model) for agent_id in player_ids}

    await emit("runtime_started", {"world": referee.world.model_dump(mode="json")})

    while referee.world.turn < config.turn_cap and not referee.world.solved:
        actor = player_ids[referee.world.turn % len(player_ids)]
        remaining_turns = config.turn_cap - referee.world.turn
        view = next(item for item in puzzle.agents if item.agent_id == actor)

        if use_scripted:
            decision = scripted_decision(actor, referee.world, events)
        else:
            messages = build_player_context_messages(
                agent_id=actor,
                view=view,
                world=referee.world,
                events=events,
                remaining_turns=remaining_turns,
            )
            decision = await players[actor].take_turn(messages)

        await apply_player_decision(
            actor=actor,
            decision=decision,
            referee=referee,
            bus=bus,
            emit=emit,
        )

        if referee.world.solved:
            await emit(
                "puzzle_solved",
                {
                    "turn": referee.world.turn,
                    "world": referee.world.model_dump(mode="json"),
                },
            )
            break

    if not referee.world.solved:
        await emit(
            "puzzle_failed",
            {
                "turn": referee.world.turn,
                "turn_cap": config.turn_cap,
                "world": referee.world.model_dump(mode="json"),
            },
        )

    return referee.world


async def apply_player_decision(
    *,
    actor: str,
    decision: PlayerDecision,
    referee: Referee,
    bus: MessageBus,
    emit: EmitEvent,
) -> None:
    if decision.type == "send_public":
        text = decision.text or ""
        bus.send_public(actor, text)
        referee.world.turn += 1
        await emit("agent_message_public", {"sender": actor, "text": text})
        return

    if decision.type == "send_dm":
        text = decision.text or ""
        recipient = decision.recipient or ""
        bus.send_dm(actor, recipient, text)
        referee.world.turn += 1
        await emit("agent_message_dm", {"sender": actor, "recipient": recipient, "text": text})
        return

    if decision.type == "wait":
        referee.world.turn += 1
        await emit("agent_action", {"actor": actor, "decision": decision.model_dump(mode="json")})
        return

    if decision.type == "examine":
        if not decision.target:
            referee.world.turn += 1
            await emit("error", {"message": f"{actor} tried to examine without a target"})
            return
        action = Action(actor=actor, verb="examine", targets=[decision.target])
    elif decision.type == "act" and decision.action is not None:
        action = decision.action.model_copy(update={"actor": actor})
    else:
        referee.world.turn += 1
        await emit("error", {"message": f"{actor} produced an invalid decision"})
        return

    await emit("agent_action", {"action": action.model_dump(mode="json")})
    result = referee.apply(action)
    await emit("action_result", result.model_dump(mode="json"))
    await emit("world_update", {"world": referee.world.model_dump(mode="json"), "result": result.model_dump(mode="json")})


def scripted_decision(actor: str, world: WorldState, events: list[Event]) -> PlayerDecision:
    public_text = "\n".join(
        str(event.payload.get("text", ""))
        for event in events
        if event.type == "agent_message_public"
    )
    actor_reveals = world.revealed_properties.get(actor, set())
    chest_locked = bool(world.objects["old_chest"].properties.get("locked"))
    pass_hidden = bool(world.objects["exit_pass"].properties.get("hidden"))

    if actor == "p1" and "brass_key" not in world.revealed_properties.get("p3", set()):
        return PlayerDecision(
            type="act",
            action=Action(actor=actor, verb="give", targets=["brass_key"], args={"recipient": "p3"}),
        )

    if actor == "p2":
        if "portrait.hidden_code" not in actor_reveals:
            return PlayerDecision(type="examine", target="portrait")
        if "729" not in public_text:
            return PlayerDecision(type="send_public", text="The portrait reveals the chest code: 729.")

    if actor == "p3":
        if world.agent_locations["p3"] != "library":
            return PlayerDecision(
                type="act",
                action=Action(actor=actor, verb="move", targets=["library"]),
            )
        if chest_locked and "brass_key" in actor_reveals and "729" in public_text:
            return PlayerDecision(
                type="act",
                action=Action(actor=actor, verb="unlock", targets=["old_chest", "brass_key"], args={"code": "729"}),
            )
        if not pass_hidden:
            return PlayerDecision(
                type="act",
                action=Action(actor=actor, verb="use", targets=["exit_pass", "exit_door"]),
            )

    return PlayerDecision(type="wait")

