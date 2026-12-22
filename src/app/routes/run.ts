/** What the team runs the community with: today, spaces, levels, the start list, settings. */
import type { MemberRoutes, TeamRoutes } from "../screens.ts";

export const MEMBER = {} satisfies MemberRoutes;
export const TEAM = {
  today: () => import("../../screens/staff/today/Today.tsx"),
  spaces: () => import("../../screens/staff/spaces/Spaces.tsx"),
  space: () => import("../../screens/staff/spaces/Space.tsx"),
  levels: () => import("../../screens/staff/levels/Levels.tsx"),
  level: () => import("../../screens/staff/levels/Level.tsx"),
  start: () => import("../../screens/staff/start/Start.tsx"),
  settings: () => import("../../screens/staff/settings/Settings.tsx"),
} satisfies TeamRoutes;
