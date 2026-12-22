/** The team and its members: who wants in, who is in, events, the library, writing, bringing people along, messages. */
import type { MemberRoutes, TeamRoutes } from "../screens.ts";

export const MEMBER = {} satisfies MemberRoutes;
export const TEAM = {
  approve: () => import("../../screens/staff/approve/Approve.tsx"),
  members: () => import("../../screens/staff/members/Members.tsx"),
  member: () => import("../../screens/staff/member/Member.tsx"),
  events: () => import("../../screens/staff/events/Events.tsx"),
  event: () => import("../../screens/staff/events/Event.tsx"),
  library: () => import("../../screens/staff/library/Library.tsx"),
  write: () => import("../../screens/staff/write/Write.tsx"),
  import: () => import("../../screens/staff/import/Import.tsx"),
  messages: () => import("../../screens/staff/threads/Threads.tsx"),
  message: () => import("../../screens/staff/threads/Thread.tsx"),
} satisfies TeamRoutes;
