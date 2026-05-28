import { motion } from "framer-motion";
import type { AgentId } from "@/lib/visual/types";

const AGENT_COLORS: Record<AgentId, string> = {
  p1: "#d96a3a",
  p2: "#3d7fc4",
  p3: "#5fa64a",
};

interface AgentAvatarProps {
  agentId: AgentId;
  extraCount?: number;
  highlightSeq?: number;
}

export function AgentAvatar({ agentId, extraCount = 0, highlightSeq }: AgentAvatarProps) {
  const color = AGENT_COLORS[agentId];

  return (
    <g>
      <ellipse cx={0} cy={14} rx={11} ry={3} fill="#000" opacity={0.18} />
      <rect x={-9} y={-2} width={18} height={16} rx={4} fill={color} stroke="#1f2933" strokeWidth={1.5} />
      <path d={`M -9 -2 H 9 V 1 H -9 Z`} fill="#000" opacity={0.15} />
      <line x1={-4.5} y1={-2} x2={-4.5} y2={14} stroke="#000" strokeWidth={0.5} opacity={0.2} />
      <line x1={4.5} y1={-2} x2={4.5} y2={14} stroke="#000" strokeWidth={0.5} opacity={0.2} />
      <circle cx={0} cy={-9} r={8} fill="#f2d2b0" stroke="#1f2933" strokeWidth={1.5} />
      <circle cx={-2.5} cy={-9.5} r={0.9} fill="#1f2933" />
      <circle cx={2.5} cy={-9.5} r={0.9} fill="#1f2933" />
      <path d="M -1.6 -6.4 Q 0 -5.6 1.6 -6.4" stroke="#1f2933" strokeWidth={0.7} fill="none" strokeLinecap="round" />
      <AgentHat agentId={agentId} color={color} />
      <circle cx={0} cy={0} r={18} fill="none" stroke={color} strokeWidth={1.5} opacity={0.55} />
      <text x={0} y={20} textAnchor="middle" fontSize={9} fontWeight={700} fill="#1f2933">
        {agentId.toUpperCase()}
      </text>
      {extraCount > 0 ? (
        <g transform="translate(20, -20)">
          <circle r={8} fill="#b56b2b" stroke="#1f2933" strokeWidth={1} />
          <text textAnchor="middle" y={3} fontSize={9} fontWeight={700} fill="white">
            +{extraCount}
          </text>
        </g>
      ) : null}
      {highlightSeq !== undefined ? (
        <motion.circle
          key={highlightSeq}
          r={20}
          fill="none"
          stroke="#fbd957"
          strokeWidth={3}
          initial={{ opacity: 1, scale: 0.6 }}
          animate={{ opacity: 0, scale: 1.4 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          pointerEvents="none"
        />
      ) : null}
    </g>
  );
}

function AgentHat({ agentId, color }: { agentId: AgentId; color: string }) {
  if (agentId === "p1") {
    return (
      <g>
        <path
          d="M -7.5 -13 Q -6 -19 0 -19 Q 6 -19 7.5 -13 Z"
          fill={color}
          stroke="#1f2933"
          strokeWidth={1}
        />
        <ellipse cx={3} cy={-13.4} rx={6} ry={1.2} fill={color} stroke="#1f2933" strokeWidth={1} />
      </g>
    );
  }
  if (agentId === "p2") {
    return (
      <g>
        <rect x={-5} y={-21} width={10} height={9} rx={0.8} fill={color} stroke="#1f2933" strokeWidth={1} />
        <rect x={-9} y={-13.5} width={18} height={2.2} rx={0.5} fill={color} stroke="#1f2933" strokeWidth={1} />
        <rect x={-5} y={-13.5} width={10} height={1} fill="#1f2933" opacity={0.3} />
      </g>
    );
  }
  if (agentId === "p3") {
    return (
      <g>
        <path
          d="M -7 -13 Q -7.5 -21 0 -21 Q 7.5 -21 7 -13 Z"
          fill={color}
          stroke="#1f2933"
          strokeWidth={1}
        />
        <path d="M -7 -13 H 7" stroke="#1f2933" strokeWidth={0.8} />
        <circle cx={0} cy={-21.5} r={1.5} fill="#fff" stroke="#1f2933" strokeWidth={0.6} />
      </g>
    );
  }
  return null;
}
