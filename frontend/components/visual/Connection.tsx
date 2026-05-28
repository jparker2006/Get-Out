import type { RoomConnection } from "@/lib/visual/layout";

interface ConnectionProps {
  conn: RoomConnection;
  dimmed?: boolean;
}

export function Connection({ conn, dimmed = false }: ConnectionProps) {
  return (
    <line
      x1={conn.x1}
      y1={conn.y1}
      x2={conn.x2}
      y2={conn.y2}
      stroke="#8a715a"
      strokeWidth={4}
      strokeLinecap="round"
      strokeDasharray="2 8"
      opacity={dimmed ? 0.25 : 0.7}
    />
  );
}
