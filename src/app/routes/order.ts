/** Keeping order: reports from outside, a helper's space, reports and decisions, objections, house rules, the legal pages. */
import type { MemberRoutes, TeamRoutes } from "../screens.ts";

export const MEMBER = {
  report: () => import("../../screens/visitor/report/Report.tsx"),
  reported: () => import("../../screens/helper/Reported.tsx"),
  decisions: () => import("../../legal/Decisions.tsx"),
  houserules: () => import("../../legal/HouseRules.tsx"),
  legal: () => import("../../legal/Legal.tsx"),
} satisfies MemberRoutes;
export const TEAM = {
  reports: () => import("../../screens/staff/order/Reports.tsx"),
  report: () => import("../../screens/staff/order/Report.tsx"),
} satisfies TeamRoutes;
