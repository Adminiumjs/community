/** The team's menu: eight words. What stands under one of them is reached from there. */
import type { MessageKey } from "../i18n/en.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import type { TableAction, TeamMe } from "./port.ts";

export interface TeamItem { view: StaffView; label: MessageKey; needs: [table: string, action: TableAction] }
export const TEAM_MENU: readonly TeamItem[] = [
  { view: "today", label: "team.today", needs: ["posts", "read"] },
  { view: "spaces", label: "team.spaces", needs: ["spaces", "read"] },
  { view: "members", label: "team.members", needs: ["admissions", "read"] },
  { view: "events", label: "team.events", needs: ["events", "read"] },
  { view: "library", label: "team.library", needs: ["library_items", "read"] },
  { view: "reports", label: "team.reports", needs: ["reports", "read"] },
  { view: "levels", label: "team.levels", needs: ["levels", "read"] },
  { view: "settings", label: "team.settings", needs: ["settings", "update"] },
];
const UNDER: Partial<Record<StaffView, StaffView>> = { space: "spaces", member: "members", approve: "members", import: "members", messages: "members", message: "members", event: "events", report: "reports", level: "levels", start: "today", write: "spaces" };
export const underOf = (view: StaffView): StaffView => UNDER[view] ?? view;
/** What an address asks for by itself, as Adminium's sidebar reads it: the start list stands under Today, and only the owner has it. */
const asks = (view: StaffView): TeamItem["needs"] | null => {
  const entry = SURFACE_NAV.find((e) => e.side === "staff" && e.view === view);
  const right = entry === undefined || !("requires" in entry) ? null : /^table:@(\w+):(\w+)$/.exec(entry.requires);
  return right === null ? null : [right[1]!, right[2] as TableAction];
};
/** Opened by somebody who lacks the right to it, a page would only fail: so it is not opened, and not offered. */
export const mayOpen = (me: TeamMe, view: StaffView): boolean => {
  const item = TEAM_MENU.find((i) => i.view === underOf(view));
  const own = asks(view);
  return me.role !== null && item !== undefined && me.can(...item.needs) && (own === null || me.can(...own));
};
