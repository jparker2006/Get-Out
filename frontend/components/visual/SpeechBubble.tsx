import { motion } from "framer-motion";

interface SpeechBubbleProps {
  x: number;
  y: number;
  text: string;
  variant: "public" | "dm";
}

const PUBLIC_BG = "#ffffff";
const PUBLIC_BORDER = "#1f2933";
const DM_BG = "#ede5ff";
const DM_BORDER = "#7d5fc4";

const FONT_SIZE = 11;
const LINE_HEIGHT = 13;
const PAD_X = 8;
const PAD_Y = 6;
const MAX_LINES = 3;
const MAX_CHARS_PER_LINE = 28;
const BUBBLE_WIDTH = 180;
const TAIL_HEIGHT = 6;
const GAP_ABOVE_AVATAR = 26;

export function SpeechBubble({ x, y, text, variant }: SpeechBubbleProps) {
  const lines = wrapText(text, MAX_CHARS_PER_LINE, MAX_LINES);
  const bubbleHeight = PAD_Y * 2 + lines.length * LINE_HEIGHT;
  const fill = variant === "dm" ? DM_BG : PUBLIC_BG;
  const stroke = variant === "dm" ? DM_BORDER : PUBLIC_BORDER;
  const top = y - GAP_ABOVE_AVATAR - TAIL_HEIGHT - bubbleHeight;

  return (
    <motion.g
      transform={`translate(${x}, ${top})`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      pointerEvents="none"
    >
      <rect
        x={-BUBBLE_WIDTH / 2}
        y={0}
        width={BUBBLE_WIDTH}
        height={bubbleHeight}
        rx={6}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.2}
      />
      <path
        d={`M -5 ${bubbleHeight} L 0 ${bubbleHeight + TAIL_HEIGHT} L 5 ${bubbleHeight} Z`}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.2}
      />
      <text
        x={-BUBBLE_WIDTH / 2 + PAD_X}
        y={PAD_Y + FONT_SIZE}
        fontSize={FONT_SIZE}
        fill="#1f2933"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {lines.map((line, i) => (
          <tspan key={i} x={-BUBBLE_WIDTH / 2 + PAD_X} dy={i === 0 ? 0 : LINE_HEIGHT}>
            {line}
          </tspan>
        ))}
      </text>
    </motion.g>
  );
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        const last = lines[lines.length - 1];
        lines[lines.length - 1] = last.slice(0, Math.max(0, maxChars - 1)) + "…";
        return lines;
      }
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      const last = lines[lines.length - 1];
      lines[lines.length - 1] = last.slice(0, Math.max(0, maxChars - 1)) + "…";
    }
  }
  return lines;
}
