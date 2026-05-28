import type { RoomRect } from "@/lib/visual/layout";

interface RoomShapeProps {
  rect: RoomRect;
  name: string;
  dimmed: boolean;
}

export function RoomShape({ rect, name, dimmed }: RoomShapeProps) {
  return (
    <g opacity={dimmed ? 0.3 : 1}>
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.width}
        height={rect.height}
        rx={8}
        fill="#fbf7ef"
        stroke="#5a4634"
        strokeWidth={3}
      />
      <rect
        x={rect.x + 6}
        y={rect.y + 6}
        width={rect.width - 12}
        height={rect.height - 12}
        rx={5}
        fill="url(#floor-dots)"
      />
      <rect
        x={rect.x + 6}
        y={rect.y + 6}
        width={rect.width - 12}
        height={rect.height - 12}
        rx={5}
        fill="url(#room-corner-light)"
      />
      <rect
        x={rect.x + 6}
        y={rect.y + 6}
        width={rect.width - 12}
        height={rect.height - 12}
        rx={5}
        fill="none"
        stroke="#c8b89a"
        strokeWidth={1}
      />
      <rect x={rect.x - 1} y={rect.y - 1} width={6} height={6} fill="#3a2a18" rx={1} />
      <rect x={rect.x + rect.width - 5} y={rect.y - 1} width={6} height={6} fill="#3a2a18" rx={1} />
      <rect x={rect.x - 1} y={rect.y + rect.height - 5} width={6} height={6} fill="#3a2a18" rx={1} />
      <rect
        x={rect.x + rect.width - 5}
        y={rect.y + rect.height - 5}
        width={6}
        height={6}
        fill="#3a2a18"
        rx={1}
      />
      {!dimmed ? (
        <g>
          <rect
            x={rect.x + 8}
            y={rect.y + 6}
            width={Math.max(80, name.length * 6.5)}
            height={14}
            rx={3}
            fill="#5a4634"
            opacity={0.85}
          />
          <text
            x={rect.x + 12}
            y={rect.y + 16}
            fontSize={10}
            fontWeight={600}
            fill="#fbf7ef"
            style={{ letterSpacing: 0.3 }}
          >
            {name}
          </text>
        </g>
      ) : null}
    </g>
  );
}
