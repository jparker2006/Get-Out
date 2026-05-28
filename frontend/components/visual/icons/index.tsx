import type { IconKind } from "@/lib/visual/types";

export const ICON_KINDS: IconKind[] = [
  "door",
  "key",
  "keycard",
  "safe",
  "chest",
  "lock",
  "terminal",
  "paper",
  "light",
  "lever",
  "jar",
  "monocle",
  "generic",
];

export function symbolIdFor(kind: IconKind): string {
  return `icon-${kind}`;
}

export function IconDefs() {
  return (
    <defs>
      <pattern
        id="floor-dots"
        x="0"
        y="0"
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
      >
        <circle cx="7" cy="7" r="0.7" fill="#c8b89a" opacity="0.55" />
      </pattern>

      <radialGradient id="room-corner-light" cx="0.2" cy="0.2" r="0.7">
        <stop offset="0%" stopColor="#fff4d8" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#fff4d8" stopOpacity="0" />
      </radialGradient>

      <radialGradient id="terminal-glow" cx="0.5" cy="0.5" r="0.55">
        <stop offset="0%" stopColor="#9af0b3" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#3a8a5a" stopOpacity="1" />
      </radialGradient>

      <radialGradient id="light-glow" cx="0.5" cy="0.4" r="0.55">
        <stop offset="0%" stopColor="#fff3b0" stopOpacity="1" />
        <stop offset="100%" stopColor="#ffce4a" stopOpacity="1" />
      </radialGradient>

      <symbol id="icon-door" viewBox="0 0 24 24">
        <rect x="3" y="2" width="18" height="22" rx="1" fill="#5a4634" stroke="#3a2a1a" strokeWidth="1.2" />
        <rect x="4.5" y="3.5" width="15" height="19" rx="0.5" fill="#8b6240" stroke="#3a2a1a" strokeWidth="0.8" />
        <line x1="4.5" y1="9" x2="19.5" y2="9" stroke="#3a2a1a" strokeWidth="0.6" />
        <line x1="4.5" y1="17" x2="19.5" y2="17" stroke="#3a2a1a" strokeWidth="0.6" />
        <rect x="6" y="11" width="12" height="4" rx="0.5" fill="#7a5234" stroke="#3a2a1a" strokeWidth="0.5" />
        <circle cx="17" cy="13" r="1.1" fill="#f0d27a" stroke="#3a2a1a" strokeWidth="0.5" />
        <rect x="3" y="5" width="1.5" height="1.5" fill="#3a3030" />
        <rect x="3" y="11" width="1.5" height="1.5" fill="#3a3030" />
        <rect x="3" y="17" width="1.5" height="1.5" fill="#3a3030" />
      </symbol>

      <symbol id="icon-door-open" viewBox="0 0 24 24">
        <rect x="3" y="2" width="18" height="22" rx="1" fill="#3a2a1a" />
        <rect x="3" y="2" width="2" height="22" fill="#5a4634" />
        <rect x="19" y="2" width="2" height="22" fill="#5a4634" />
        <path d="M5 4 L13 6 L13 22 L5 22 Z" fill="#a06b4a" stroke="#3a2a1a" strokeWidth="1" />
        <line x1="5" y1="9" x2="13" y2="9.5" stroke="#3a2a1a" strokeWidth="0.5" />
        <line x1="5" y1="17" x2="13" y2="17.5" stroke="#3a2a1a" strokeWidth="0.5" />
        <circle cx="11.5" cy="14" r="0.8" fill="#f0d27a" stroke="#3a2a1a" strokeWidth="0.4" />
        <rect x="5" y="5" width="1" height="1" fill="#3a3030" />
        <rect x="5" y="11" width="1" height="1" fill="#3a3030" />
        <rect x="5" y="17" width="1" height="1" fill="#3a3030" />
      </symbol>

      <symbol id="icon-key" viewBox="0 0 24 24">
        <circle cx="7" cy="12" r="5" fill="#d4a142" stroke="#6e4a14" strokeWidth="1.2" />
        <circle cx="7" cy="12" r="2" fill="#3a2a14" />
        <rect x="7" y="11" width="14" height="2.2" fill="#d4a142" stroke="#6e4a14" strokeWidth="0.8" />
        <rect x="17" y="13.2" width="2" height="3" fill="#d4a142" stroke="#6e4a14" strokeWidth="0.6" />
        <rect x="20" y="13.2" width="2" height="2.2" fill="#d4a142" stroke="#6e4a14" strokeWidth="0.6" />
      </symbol>

      <symbol id="icon-keycard" viewBox="0 0 24 24">
        <rect x="2" y="6" width="20" height="12" rx="1.5" fill="#3d6da8" stroke="#1f3a5e" strokeWidth="1.2" />
        <rect x="4" y="9" width="9" height="2" fill="#f0c14a" />
        <rect x="4" y="13" width="6" height="1.4" fill="#cfe2f7" />
        <rect x="16" y="9" width="4" height="6" rx="0.5" fill="#d4a142" stroke="#6e4a14" strokeWidth="0.6" />
        <line x1="17" y1="10.5" x2="19" y2="10.5" stroke="#3a2a14" strokeWidth="0.4" />
        <line x1="17" y1="12" x2="19" y2="12" stroke="#3a2a14" strokeWidth="0.4" />
        <line x1="17" y1="13.5" x2="19" y2="13.5" stroke="#3a2a14" strokeWidth="0.4" />
      </symbol>

      <symbol id="icon-safe" viewBox="0 0 24 24">
        <rect x="3" y="3" width="18" height="18" rx="1.5" fill="#4a4e54" stroke="#1f2226" strokeWidth="1.5" />
        <rect x="5" y="5" width="14" height="14" rx="1" fill="#6e7279" stroke="#1f2226" strokeWidth="0.8" />
        <circle cx="13" cy="12" r="4" fill="#3a3c40" stroke="#1f2226" strokeWidth="0.8" />
        <circle cx="13" cy="12" r="3" fill="none" stroke="#8e9098" strokeWidth="0.4" strokeDasharray="0.5 1.2" />
        <circle cx="13" cy="12" r="0.7" fill="#e2e2e2" />
        <line x1="13" y1="12" x2="15.5" y2="9.5" stroke="#e2e2e2" strokeWidth="0.9" strokeLinecap="round" />
        <rect x="6" y="6" width="1.2" height="1.2" fill="#1f2226" />
        <rect x="17" y="6" width="1.2" height="1.2" fill="#1f2226" />
        <rect x="6" y="17" width="1.2" height="1.2" fill="#1f2226" />
        <rect x="17" y="17" width="1.2" height="1.2" fill="#1f2226" />
      </symbol>

      <symbol id="icon-chest" viewBox="0 0 24 24">
        <rect x="3" y="11" width="18" height="10" rx="0.8" fill="#8a5a32" stroke="#3e2a18" strokeWidth="1.2" />
        <path d="M3 11 Q3 5 12 5 Q21 5 21 11 Z" fill="#a06a3a" stroke="#3e2a18" strokeWidth="1.2" />
        <rect x="3" y="9.5" width="18" height="1.8" fill="#5e3e22" stroke="#3e2a18" strokeWidth="0.6" />
        <rect x="3" y="15" width="18" height="1.4" fill="#5e3e22" stroke="#3e2a18" strokeWidth="0.5" />
        <rect x="10" y="11" width="4" height="6" fill="#d4a14a" stroke="#3e2a18" strokeWidth="0.8" />
        <rect x="11" y="13" width="2" height="2.5" fill="#3e2a18" />
        <circle cx="12" cy="14" r="0.5" fill="#f4d090" />
      </symbol>

      <symbol id="icon-lock" viewBox="0 0 24 24">
        <path d="M7 11 V8 Q7 3 12 3 Q17 3 17 8 V11" fill="none" stroke="#3a3c40" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="3.5" y="11" width="17" height="11" rx="1.8" fill="#6a6c70" stroke="#2a2c2f" strokeWidth="1.2" />
        <rect x="5" y="12.5" width="14" height="8" rx="0.8" fill="#8e9098" opacity="0.5" />
        <circle cx="12" cy="15.5" r="1.6" fill="#3a3c40" />
        <rect x="11.3" y="15.5" width="1.4" height="4" fill="#3a3c40" />
      </symbol>

      <symbol id="icon-terminal" viewBox="0 0 24 24">
        <rect x="2" y="3" width="20" height="14" rx="1" fill="#1a1c20" stroke="#0c0d0f" strokeWidth="1.2" />
        <rect x="3.5" y="4.5" width="17" height="11" rx="0.4" fill="url(#terminal-glow)" />
        <rect x="4.5" y="6" width="6" height="0.7" fill="#dffce4" opacity="0.9" />
        <rect x="4.5" y="7.6" width="10" height="0.7" fill="#dffce4" opacity="0.9" />
        <rect x="4.5" y="9.2" width="4" height="0.7" fill="#dffce4" opacity="0.9" />
        <rect x="4.5" y="11.5" width="12" height="0.7" fill="#dffce4" opacity="0.9" />
        <rect x="4.5" y="13.1" width="8" height="0.7" fill="#dffce4" opacity="0.9" />
        <rect x="9" y="17" width="6" height="2" fill="#3a3c40" />
        <rect x="6" y="19" width="12" height="2.5" rx="0.5" fill="#2a2c30" />
        <ellipse cx="12" cy="20.2" rx="3" ry="0.5" fill="#1a1c20" />
      </symbol>

      <symbol id="icon-paper" viewBox="0 0 24 24">
        <path d="M5 3 H17 L21 7 V22 H5 Z" fill="#f4ecd4" stroke="#7a6a4a" strokeWidth="1.2" />
        <path d="M17 3 V7 H21" fill="none" stroke="#7a6a4a" strokeWidth="1.2" />
        <path d="M17 3 L21 7" stroke="#9a8a6a" strokeWidth="0.5" opacity="0.5" />
        <line x1="7" y1="11" x2="18" y2="11" stroke="#9a8a6a" strokeWidth="0.6" />
        <line x1="7" y1="13" x2="17" y2="13" stroke="#9a8a6a" strokeWidth="0.6" />
        <line x1="7" y1="15" x2="18" y2="15" stroke="#9a8a6a" strokeWidth="0.6" />
        <line x1="7" y1="17" x2="14" y2="17" stroke="#9a8a6a" strokeWidth="0.6" />
        <line x1="7" y1="19" x2="16" y2="19" stroke="#9a8a6a" strokeWidth="0.6" />
      </symbol>

      <symbol id="icon-light" viewBox="0 0 24 24">
        <path d="M12 3 Q5 3 5 11 Q5 15 9 17 V19 H15 V17 Q19 15 19 11 Q19 3 12 3 Z" fill="url(#light-glow)" stroke="#7a5a1a" strokeWidth="1.2" />
        <circle cx="9" cy="8" r="2" fill="#fff8d0" opacity="0.7" />
        <rect x="9" y="19" width="6" height="2.5" fill="#4a4a4a" stroke="#1f2933" strokeWidth="0.5" />
        <line x1="9.5" y1="20.2" x2="14.5" y2="20.2" stroke="#2a2a2a" strokeWidth="0.4" />
        <line x1="9.5" y1="21" x2="14.5" y2="21" stroke="#2a2a2a" strokeWidth="0.4" />
      </symbol>

      <symbol id="icon-lever" viewBox="0 0 24 24">
        <rect x="3" y="17" width="18" height="4" rx="1" fill="#5a4634" stroke="#2a1e10" strokeWidth="1.2" />
        <rect x="3" y="17" width="18" height="1" fill="#7e6244" />
        <line x1="15" y1="18" x2="9" y2="5" stroke="#3a2a1a" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="15" y1="18" x2="9" y2="5" stroke="#a08868" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="9" cy="5" r="2.5" fill="#c63a2c" stroke="#2a1e10" strokeWidth="1.2" />
        <circle cx="8.3" cy="4.4" r="0.8" fill="#f08a82" opacity="0.7" />
        <circle cx="15" cy="19" r="1" fill="#3a2a1a" />
      </symbol>

      <symbol id="icon-jar" viewBox="0 0 24 24">
        <rect x="9" y="3" width="6" height="3" fill="#8a8a8a" stroke="#3a3a3a" strokeWidth="0.8" />
        <rect x="9.5" y="3.5" width="5" height="0.6" fill="#b0b0b0" />
        <path d="M7 7 Q7 6 9 6 H15 Q17 6 17 7 V20 Q17 22 15 22 H9 Q7 22 7 20 Z" fill="#bfd8e8" stroke="#3a5a7a" strokeWidth="1.2" opacity="0.85" />
        <path d="M7.5 8 Q8 8 8 9 V19" stroke="#fff" strokeWidth="0.6" fill="none" opacity="0.6" />
        <line x1="8.5" y1="11" x2="15.5" y2="11" stroke="#3a5a7a" strokeWidth="0.5" opacity="0.4" />
      </symbol>

      <symbol id="icon-monocle" viewBox="0 0 24 24">
        <circle cx="10" cy="10" r="6" fill="#dbe9f4" stroke="#2a2c30" strokeWidth="1.6" opacity="0.9" />
        <circle cx="10" cy="10" r="6" fill="none" stroke="#7a8a9a" strokeWidth="0.6" />
        <line x1="14" y1="14" x2="20" y2="20" stroke="#2a2c30" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="20" y1="20" x2="22" y2="22" stroke="#2a2c30" strokeWidth="0.8" />
        <circle cx="8" cy="8" r="1.5" fill="#ffffff" opacity="0.85" />
        <path d="M7 11 Q10 14 13 11" stroke="#ffffff" strokeWidth="0.5" fill="none" opacity="0.5" />
      </symbol>

      <symbol id="icon-generic" viewBox="0 0 24 24">
        <polygon
          points="12,3 21,8 21,16 12,21 3,16 3,8"
          fill="#c9b893"
          stroke="#5a4634"
          strokeWidth="1.4"
        />
        <polygon
          points="12,5 19,9 19,15 12,19 5,15 5,9"
          fill="none"
          stroke="#7a6a4a"
          strokeWidth="0.6"
        />
        <text x="12" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5a4634">
          ?
        </text>
      </symbol>
    </defs>
  );
}
