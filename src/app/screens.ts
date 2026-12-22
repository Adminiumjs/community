/**
 * What a screen is given, and how the five route files name theirs. A screen is a default export in a file of its own; its
 * route file names it under its view, and `src/app` draws it, so nobody writing a screen touches this folder's other files.
 *
 * A route file holds both sides in two exports of plain functions: a build leaves out the side it does not carry.
 */
import type { ComponentType } from "react";

import type { Community, Me, Space } from "../data/core/community.ts";
import type { MemberPort } from "../data/core/port.ts";
import type { TeamPort } from "../staff/port.ts";
import type { MemberView, StaffView } from "../surface-nav.ts";

export interface MemberScreenProps {
  port: MemberPort;
  community: Community;
  /** Who is signed in, or null for a visitor. */
  me: Me | null;
  /** Their spaces, and after them the ones they lack (`lacks`). */
  spaces: Space[];
  /** The screen's own part of the address, or null. */
  rest: string | null;
}
export interface TeamScreenProps {
  port: TeamPort;
  rest: string | null;
}
type Load<P> = () => Promise<{ default: ComponentType<P> }>;
/** What stands at the empty address: the community's own page for a visitor, or home for a member, or how it stands with somebody who is not in. */
export type MemberSlot = MemberView | "offer" | "standing";
export type MemberRoutes = Partial<Record<MemberSlot, Load<MemberScreenProps>>>;
export type TeamRoutes = Partial<Record<StaffView, Load<TeamScreenProps>>>;
