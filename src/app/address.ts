/** The address of a member's screen, for real links: opened in a new tab, copied, or read out as where it goes. */
import { entryForPath, paramForPath, pathForParam, pathForView, pathUnderBase } from "@adminiumjs/app-kit/url";
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import { SURFACE_NAV, SURFACE_PARAMS, type MemberView, type StaffView } from "../surface-nav.ts";

const nav = <V extends string>(side: string) => SURFACE_NAV.filter((e) => e.side === side) as unknown as readonly SurfaceNavEntry<V>[];
const params = <V extends string>(side: string) => SURFACE_PARAMS.filter((e) => e.side === side) as unknown as readonly SurfaceParamEntry<V>[];
export const MEMBER_NAV = nav<MemberView>("customer");
export const MEMBER_PARAMS = params<MemberView>("customer");
export const TEAM_NAV = nav<StaffView>("staff");
export const TEAM_PARAMS = params<StaffView>("staff");

/** Whether an address under this page's own names nothing here: mistyped, old, or the other side's. The empty one is home. */
export const leadsNowhere = (side: "customer" | "staff", pathname: string, under: string): boolean => {
  const path = pathUnderBase(pathname, under);
  return path !== "" && paramForPath(side === "staff" ? TEAM_PARAMS : MEMBER_PARAMS, path) === null && entryForPath(side === "staff" ? TEAM_NAV : MEMBER_NAV, path) === null;
};
let base = "/";
/** Where this page is served, once the address is kept in step. */
export const setBase = (at: string): void => {
  base = at;
};
export const hrefOf = (view: MemberView, rest: string | null = null): string => `${base}${(rest === null ? null : pathForParam(MEMBER_PARAMS, view, rest)) ?? pathForView(MEMBER_NAV, view) ?? ""}`;
export const teamHref = (view: StaffView, rest: string | null = null): string => `${base}${(rest === null ? null : pathForParam(TEAM_PARAMS, view, rest)) ?? pathForView(TEAM_NAV, view) ?? ""}`;
