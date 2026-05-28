import type { PuzzleSpec, WorldState } from "@/lib/types";
import type { VisualState, Viewer } from "./types";

export function filterForViewer(
  godState: VisualState,
  viewer: Viewer,
  rawWorld: WorldState,
  rawPuzzle: PuzzleSpec,
): VisualState {
  if (viewer.mode === "god") {
    return godState;
  }

  const agentView = rawPuzzle.agents.find((a) => a.agent_id === viewer.agentId);
  if (!agentView) {
    return godState;
  }

  const visibleRoomIds = new Set(agentView.visible_location_ids);
  const currentLoc = rawWorld.agent_locations[viewer.agentId];
  if (currentLoc) {
    visibleRoomIds.add(currentLoc);
  }

  return {
    ...godState,
    rooms: godState.rooms.map((room) => ({
      ...room,
      dimmed: !visibleRoomIds.has(room.id),
    })),
  };
}
