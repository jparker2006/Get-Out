import { AnimatePresence, motion } from "framer-motion";
import type { VisualObject } from "@/lib/visual/types";
import { symbolIdFor } from "./icons";

interface ObjectIconProps {
  object: VisualObject;
  size?: number;
  highlightSeq?: number;
}

export function ObjectIcon({ object, size = 22, highlightSeq }: ObjectIconProps) {
  const hidden = object.visualProps.hidden;
  const symbolId = doorSymbolFor(object) ?? symbolIdFor(object.iconKind);
  return (
    <g>
      <title>{object.name}</title>
      {hidden ? (
        <rect
          x={-size / 2 - 2}
          y={-size / 2 - 2}
          width={size + 4}
          height={size + 4}
          rx={3}
          fill="none"
          stroke="#5a4634"
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.4}
        />
      ) : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.g
          key={symbolId}
          initial={{ opacity: 0 }}
          animate={{ opacity: hidden ? 0.4 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        >
          <use
            href={`#${symbolId}`}
            width={size}
            height={size}
            x={-size / 2}
            y={-size / 2}
          />
        </motion.g>
      </AnimatePresence>
      {highlightSeq !== undefined ? (
        <motion.circle
          key={highlightSeq}
          r={size * 0.85}
          fill="none"
          stroke="#fbd957"
          strokeWidth={2.5}
          initial={{ opacity: 1, scale: 0.5 }}
          animate={{ opacity: 0, scale: 1.6 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          pointerEvents="none"
        />
      ) : null}
    </g>
  );
}

function doorSymbolFor(object: VisualObject): string | null {
  if (object.iconKind !== "door") return null;
  return object.properties.locked === false ? "icon-door-open" : "icon-door";
}
