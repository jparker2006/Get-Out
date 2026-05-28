"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";
import {
  HELD_SLOTS,
  agentSlot,
  computeRoomLayout,
  objectSlot,
} from "@/lib/visual/layout";
import type {
  AgentId,
  AnimationCue,
  VisualObject,
  VisualState,
  Viewer,
} from "@/lib/visual/types";
import { AgentAvatar } from "./AgentAvatar";
import { Connection } from "./Connection";
import { IconDefs, symbolIdFor } from "./icons";
import { ObjectIcon } from "./ObjectIcon";
import { RoomShape } from "./RoomShape";
import { SpeechBubble } from "./SpeechBubble";

const MOVE_TRANSITION = { duration: 0.7, ease: "easeInOut" as const };
const OBJECT_TRANSITION = { duration: 0.5, ease: "easeOut" as const };
const INSTANT_TRANSITION = { duration: 0 };
const FLASH_TRANSITION = { duration: 0.6, ease: "easeOut" as const };
const TOOL_FLY_TRANSITION = { duration: 0.6, ease: "easeInOut" as const };

export interface ActiveBubble {
  id: string;
  sender: AgentId;
  recipient: AgentId | null;
  text: string;
  variant: "public" | "dm";
}

interface RoomMapProps {
  state: VisualState;
  viewer: Viewer;
  cue: AnimationCue | null;
  cueSeq: number;
  instant?: boolean;
  bubbles?: ActiveBubble[];
}

export function RoomMap({
  state,
  viewer,
  cue,
  cueSeq,
  instant = false,
  bubbles = [],
}: RoomMapProps) {
  const layout = useMemo(() => computeRoomLayout(state.rooms), [state.rooms]);

  const agentsByRoom = useMemo(() => {
    const map = new Map<string, AgentId[]>();
    for (const agent of state.agents) {
      const list = map.get(agent.locationId) ?? [];
      list.push(agent.id);
      map.set(agent.locationId, list);
    }
    return map;
  }, [state.agents]);

  const positions = useMemo(
    () => computePositions(state, layout, agentsByRoom),
    [state, layout, agentsByRoom],
  );

  const moveTransition = instant ? INSTANT_TRANSITION : MOVE_TRANSITION;
  const objectTransition = instant ? INSTANT_TRANSITION : OBJECT_TRANSITION;

  const { viewBox } = layout;
  const frameLabel = viewer.mode === "god" ? "God view" : viewer.agentId.toUpperCase();

  const examineActor = cue?.kind === "examine" ? cue.actor : null;
  const examineObjectId = cue?.kind === "examine" ? cue.objectId : null;

  return (
    <svg
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      role="img"
      aria-label={`${frameLabel} map`}
      preserveAspectRatio="xMidYMid meet"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <IconDefs />

      <rect
        x={viewBox.x}
        y={viewBox.y}
        width={viewBox.width}
        height={viewBox.height}
        fill="#efe7d8"
      />

      {layout.connections.map((conn) => (
        <Connection key={`${conn.from}::${conn.to}`} conn={conn} />
      ))}

      {state.rooms.map((room) => {
        const rect = layout.rooms.get(room.id);
        if (!rect) return null;
        return <RoomShape key={room.id} rect={rect} name={room.name} dimmed={room.dimmed} />;
      })}

      {state.agents.map((agent) => {
        const target = positions.agents.get(agent.id);
        if (!target) return null;
        const extraCount = Math.max(0, (positions.carryCounts.get(agent.id) ?? 0) - HELD_SLOTS.length);
        const isExaminer = examineActor === agent.id ? cueSeq : undefined;
        return (
          <motion.g
            key={`agent-${agent.id}`}
            initial={false}
            animate={{ x: target.x, y: target.y }}
            transition={moveTransition}
          >
            <AgentAvatar agentId={agent.id} extraCount={extraCount} highlightSeq={isExaminer} />
          </motion.g>
        );
      })}

      <AnimatePresence initial={false}>
        {state.objects.map((obj) => {
          const target = positions.objects.get(obj.id);
          if (!target) return null;
          const highlight = examineObjectId === obj.id ? cueSeq : undefined;
          const exitTarget = cueExitFor(obj, cue, positions);
          return (
            <motion.g
              key={`obj-${obj.id}`}
              initial={{ x: target.x, y: target.y, opacity: 0, scale: 0 }}
              animate={{ x: target.x, y: target.y, opacity: target.opacity, scale: 1 }}
              exit={exitTarget}
              transition={instant ? INSTANT_TRANSITION : objectTransition}
            >
              <ObjectIcon object={obj} size={target.size} highlightSeq={highlight} />
            </motion.g>
          );
        })}
      </AnimatePresence>

      <CueOverlays
        cue={cue}
        cueSeq={cueSeq}
        positions={positions}
        objects={state.objects}
        instant={instant}
      />

      {bubbles
        .filter((bubble) => viewerCanSee(bubble, viewer))
        .map((bubble) => {
          const senderPos = positions.agents.get(bubble.sender);
          if (!senderPos) return null;
          let bx = senderPos.x;
          let by = senderPos.y;
          if (bubble.variant === "dm" && bubble.recipient) {
            const recipPos = positions.agents.get(bubble.recipient);
            if (recipPos) {
              bx = (senderPos.x + recipPos.x) / 2;
              by = Math.min(senderPos.y, recipPos.y);
            }
          }
          return (
            <SpeechBubble
              key={bubble.id}
              x={bx}
              y={by}
              text={bubble.text}
              variant={bubble.variant}
            />
          );
        })}
    </svg>
  );
}

function viewerCanSee(bubble: ActiveBubble, viewer: Viewer): boolean {
  if (bubble.variant === "public") return true;
  if (viewer.mode === "god") return true;
  return viewer.agentId === bubble.sender || viewer.agentId === bubble.recipient;
}

function cueExitFor(
  obj: VisualObject,
  cue: AnimationCue | null,
  positions: PositionMaps,
): { x?: number; y?: number; opacity: number; scale: number } {
  if (cue?.kind === "combine" && cue.inputs.includes(obj.id)) {
    const actorPos = positions.agents.get(cue.actor);
    if (actorPos) {
      return { x: actorPos.x, y: actorPos.y, opacity: 0, scale: 0.4 };
    }
  }
  return { opacity: 0, scale: 0 };
}

interface CueOverlaysProps {
  cue: AnimationCue | null;
  cueSeq: number;
  positions: PositionMaps;
  objects: VisualObject[];
  instant: boolean;
}

function CueOverlays({ cue, cueSeq, positions, objects, instant }: CueOverlaysProps) {
  if (!cue || instant) return null;

  if (cue.kind === "combine") {
    const actorPos = positions.agents.get(cue.actor);
    if (!actorPos) return null;
    return (
      <FlashRing key={`combine-${cueSeq}`} x={actorPos.x} y={actorPos.y} />
    );
  }

  if (cue.kind === "unlock") {
    const targetPos = positions.objects.get(cue.objectId);
    if (!targetPos) return null;
    return (
      <g pointerEvents="none">
        <FlashRing key={`unlock-flash-${cueSeq}`} x={targetPos.x} y={targetPos.y} />
        <motion.g
          key={`unlock-lock-${cueSeq}`}
          initial={{ x: targetPos.x, y: targetPos.y, opacity: 1 }}
          animate={{ x: targetPos.x, y: targetPos.y - 18, opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <use href="#icon-lock" width={14} height={14} x={-7} y={-7} />
        </motion.g>
      </g>
    );
  }

  if (cue.kind === "use-door") {
    const actorPos = positions.agents.get(cue.actor);
    const doorPos = positions.objects.get(cue.doorId);
    const tool = objects.find((o) => o.id === cue.toolId);
    if (!actorPos || !doorPos || !tool) return null;
    return (
      <motion.g
        key={`use-door-${cueSeq}`}
        initial={{ x: actorPos.x, y: actorPos.y, opacity: 1 }}
        animate={{ x: doorPos.x, y: doorPos.y, opacity: 0 }}
        transition={TOOL_FLY_TRANSITION}
        pointerEvents="none"
      >
        <use
          href={`#${symbolIdFor(tool.iconKind)}`}
          width={16}
          height={16}
          x={-8}
          y={-8}
        />
      </motion.g>
    );
  }

  return null;
}

function FlashRing({ x, y }: { x: number; y: number }) {
  return (
    <motion.circle
      cx={x}
      cy={y}
      r={22}
      fill="none"
      stroke="#fbd957"
      strokeWidth={3}
      initial={{ opacity: 1, scale: 0.5 }}
      animate={{ opacity: 0, scale: 1.6 }}
      transition={FLASH_TRANSITION}
      pointerEvents="none"
    />
  );
}

interface PositionMaps {
  agents: Map<AgentId, { x: number; y: number }>;
  objects: Map<string, { x: number; y: number; opacity: number; size: number }>;
  carryCounts: Map<AgentId, number>;
}

function computePositions(
  state: VisualState,
  layout: ReturnType<typeof computeRoomLayout>,
  agentsByRoom: Map<string, AgentId[]>,
): PositionMaps {
  const agents = new Map<AgentId, { x: number; y: number }>();
  for (const agent of state.agents) {
    const rect = layout.rooms.get(agent.locationId);
    if (!rect) continue;
    const peers = agentsByRoom.get(agent.locationId) ?? [agent.id];
    const idx = Math.max(0, peers.indexOf(agent.id));
    agents.set(agent.id, agentSlot(rect, idx, peers.length));
  }

  const looseByRoom = new Map<string, VisualObject[]>();
  const heldByAgent = new Map<AgentId, VisualObject[]>();
  for (const obj of state.objects) {
    const holder = obj.visualProps.heldBy;
    if (holder) {
      const list = heldByAgent.get(holder) ?? [];
      list.push(obj);
      heldByAgent.set(holder, list);
    } else {
      const list = looseByRoom.get(obj.locationId) ?? [];
      list.push(obj);
      looseByRoom.set(obj.locationId, list);
    }
  }

  const objects = new Map<string, { x: number; y: number; opacity: number; size: number }>();
  for (const room of state.rooms) {
    const rect = layout.rooms.get(room.id);
    if (!rect) continue;
    const loose = looseByRoom.get(room.id) ?? [];
    const opacity = room.dimmed ? 0.3 : 1;
    loose.forEach((obj, i) => {
      const slot = objectSlot(rect, i, loose.length);
      objects.set(obj.id, { x: slot.x, y: slot.y, opacity, size: 22 });
    });
  }

  const carryCounts = new Map<AgentId, number>();
  for (const [agentId, carrying] of heldByAgent) {
    carryCounts.set(agentId, carrying.length);
    const aSlot = agents.get(agentId);
    if (!aSlot) continue;
    const agent = state.agents.find((a) => a.id === agentId);
    const room = agent ? state.rooms.find((r) => r.id === agent.locationId) : null;
    const opacity = room?.dimmed ? 0.3 : 1;
    carrying.slice(0, HELD_SLOTS.length).forEach((obj, i) => {
      const slot = HELD_SLOTS[i];
      objects.set(obj.id, {
        x: aSlot.x + slot.x,
        y: aSlot.y + slot.y,
        opacity,
        size: 18,
      });
    });
  }

  return { agents, objects, carryCounts };
}
