import type { PuzzleObject } from "@/lib/types";
import type { IconKind } from "./types";

const NAME_PATTERNS: Array<[RegExp, IconKind]> = [
  [/\bkeycard\b|\bbadge\b|\baccess\s*card\b/i, "keycard"],
  [/\bkey\b/i, "key"],
  [/\bsafe\b|\bvault\b/i, "safe"],
  [/\bchest\b|\bcrate\b|\btrunk\b|\bbox\b/i, "chest"],
  [/\bdoor\b|\bgate\b|\bexit\b|\bhatch\b/i, "door"],
  [/\bterminal\b|\bcomputer\b|\bconsole\b|\bscreen\b|\bmonitor\b/i, "terminal"],
  [/\bnote\b|\bpaper\b|\bletter\b|\bscrap\b|\blog(book)?\b|\bmemo\b|\bcard\b/i, "paper"],
  [/\blight\b|\blamp\b|\btorch\b|\bflashlight\b|\bcandle\b/i, "light"],
  [/\blever\b|\bswitch\b|\bbutton\b|\bcrank\b|\bvalve\b/i, "lever"],
  [/\bvial\b|\bjar\b|\bbottle\b|\bflask\b|\bbeaker\b/i, "jar"],
  [/\bmonocle\b|\bmagnifying\b|\blens\b|\bglass(es)?\b/i, "monocle"],
  [/\block\b|\bpadlock\b/i, "lock"],
];

export function objectToIconKind(object: PuzzleObject): IconKind {
  for (const [pattern, kind] of NAME_PATTERNS) {
    if (pattern.test(object.name)) {
      return kind;
    }
  }
  const props = object.properties ?? {};
  if ("requires_key" in props || "opens" in props || "unlocks" in props) {
    return "key";
  }
  if ("locked" in props) {
    return "lock";
  }
  return "generic";
}
