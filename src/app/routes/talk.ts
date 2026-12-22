/** Everything a member does inside: home, spaces, posts, replies, events, the library, the other members. */
import type { MemberRoutes, TeamRoutes } from "../screens.ts";

export const MEMBER = {
  home: () => import("../../screens/member/home/Home.tsx"),
  search: () => import("../../screens/member/home/Search.tsx"),
  spaces: () => import("../../screens/member/space/Spaces.tsx"),
  space: () => import("../../screens/member/space/Space.tsx"),
  post: () => import("../../screens/member/post/Post.tsx"),
  write: () => import("../../screens/member/post/Write.tsx"),
  replies: () => import("../../screens/member/replies/Replies.tsx"),
  events: () => import("../../screens/member/events/Events.tsx"),
  event: () => import("../../screens/member/events/Event.tsx"),
  library: () => import("../../screens/member/library/Library.tsx"),
  item: () => import("../../screens/member/library/Item.tsx"),
  members: () => import("../../screens/member/members/Members.tsx"),
  card: () => import("../../screens/member/members/Card.tsx"),
} satisfies MemberRoutes;
export const TEAM = {} satisfies TeamRoutes;
