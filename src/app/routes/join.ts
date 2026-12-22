/** What the community is and costs, joining, paying, one's membership and account. */
import type { MemberRoutes, TeamRoutes } from "../screens.ts";

export const MEMBER = {
  offer: () => import("../../screens/visitor/offer/Offer.tsx"),
  levels: () => import("../../screens/visitor/offer/Offer.tsx"),
  join: () => import("../../screens/visitor/join/Join.tsx"),
  standing: () => import("../../screens/visitor/join/Standing.tsx"),
  pay: () => import("../../screens/visitor/pay/Pay.tsx"),
  membership: () => import("../../screens/member/account/Membership.tsx"),
  notices: () => import("../../screens/member/account/Notices.tsx"),
  account: () => import("../../screens/member/account/Account.tsx"),
  cancel: () => import("../../screens/member/account/Cancel.tsx"),
  withdraw: () => import("../../screens/member/account/Withdraw.tsx"),
  messages: () => import("../../screens/member/account/Messages.tsx"),
  message: () => import("../../screens/member/account/Message.tsx"),
} satisfies MemberRoutes;
export const TEAM = {} satisfies TeamRoutes;
