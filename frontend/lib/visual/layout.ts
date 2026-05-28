import type { Position } from "@/lib/types";

export interface LayoutInput {
  id: string;
  connections: string[];
  position?: Position | null;
}

export const ROOM_WIDTH = 220;
export const ROOM_HEIGHT = 150;

const CELL_W = 300;
const CELL_H = 220;
const PADDING = 40;

export interface RoomRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface RoomConnection {
  from: string;
  to: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
}

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoomLayout {
  viewBox: ViewBox;
  rooms: Map<string, RoomRect>;
  connections: RoomConnection[];
}

export interface SlotPoint {
  x: number;
  y: number;
}

export function computeRoomLayout(rooms: LayoutInput[]): RoomLayout {
  if (rooms.length === 0) {
    return {
      viewBox: { x: 0, y: 0, width: ROOM_WIDTH + PADDING * 2, height: ROOM_HEIGHT + PADDING * 2 },
      rooms: new Map(),
      connections: [],
    };
  }

  const positions = resolvePositions(rooms);
  const xs = rooms.map((room) => positions.get(room.id)!.x);
  const ys = rooms.map((room) => positions.get(room.id)!.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  const rects = new Map<string, RoomRect>();
  for (const room of rooms) {
    const pos = positions.get(room.id)!;
    const centerX = PADDING + ROOM_WIDTH / 2 + (pos.x - minX) * CELL_W;
    const centerY = PADDING + ROOM_HEIGHT / 2 + (pos.y - minY) * CELL_H;
    rects.set(room.id, {
      id: room.id,
      x: centerX - ROOM_WIDTH / 2,
      y: centerY - ROOM_HEIGHT / 2,
      width: ROOM_WIDTH,
      height: ROOM_HEIGHT,
      centerX,
      centerY,
    });
  }

  const totalW = PADDING * 2 + ROOM_WIDTH + (maxX - minX) * CELL_W;
  const totalH = PADDING * 2 + ROOM_HEIGHT + (maxY - minY) * CELL_H;

  const seen = new Set<string>();
  const connections: RoomConnection[] = [];
  for (const room of rooms) {
    const a = rects.get(room.id);
    if (!a) continue;
    for (const otherId of room.connections) {
      const b = rects.get(otherId);
      if (!b) continue;
      const key = [room.id, otherId].sort().join("::");
      if (seen.has(key)) continue;
      seen.add(key);
      connections.push({
        from: room.id,
        to: otherId,
        x1: a.centerX,
        y1: a.centerY,
        x2: b.centerX,
        y2: b.centerY,
        midX: (a.centerX + b.centerX) / 2,
        midY: (a.centerY + b.centerY) / 2,
      });
    }
  }

  return {
    viewBox: { x: 0, y: 0, width: totalW, height: totalH },
    rooms: rects,
    connections,
  };
}

function resolvePositions(rooms: LayoutInput[]): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const allHave = rooms.every(
    (room) => room.position && Number.isFinite(room.position.x) && Number.isFinite(room.position.y),
  );
  if (allHave) {
    for (const room of rooms) {
      out.set(room.id, { x: room.position!.x, y: room.position!.y });
    }
    return out;
  }
  const n = rooms.length;
  const radius = Math.max(1, n / (2 * Math.PI));
  rooms.forEach((room, i) => {
    const angle = (i / n) * 2 * Math.PI;
    out.set(room.id, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  });
  return out;
}

export function agentSlot(room: RoomRect, index: number, total: number): SlotPoint {
  const safeTotal = Math.max(1, total);
  const xFraction = (index + 1) / (safeTotal + 1);
  return {
    x: room.x + room.width * xFraction,
    y: room.centerY + room.height * 0.18,
  };
}

export function objectSlot(room: RoomRect, index: number, total: number): SlotPoint {
  const safeTotal = Math.max(1, total);
  const xFraction = (index + 1) / (safeTotal + 1);
  return {
    x: room.x + room.width * xFraction,
    y: room.centerY - room.height * 0.18,
  };
}

export const HELD_SLOTS: ReadonlyArray<SlotPoint> = [
  { x: 18, y: 6 },
  { x: -18, y: 6 },
  { x: 0, y: -24 },
];
