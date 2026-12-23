/**
 * The app's screens as data: the one list the builds and the pages read. The kit keeps the address in step with it, and a
 * build of the team's side writes it down for Adminium's sidebar.
 *
 * Icons are lucide names: the Vite config reads this module, so nothing here may touch the page.
 */
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/en.ts";

/** The `/apps/<key>/` part of an address: the manifest's key. */
export const APP_KEY = "community";
export const APP_LABEL_KEY: MessageKey = "app.name";

export type MemberView =
  | "home" | "levels" | "join" | "pay" | "signin" | "membership" | "notices" | "account" | "decisions" | "cancel" | "withdraw" | "legal" | "houserules" | "report" | "messages" | "message"
  | "spaces" | "space" | "post" | "write" | "replies" | "events" | "event" | "library" | "item" | "members" | "card" | "search" | "reported";
export type StaffView =
  | "today" | "spaces" | "space" | "members" | "member" | "events" | "event" | "library" | "reports" | "report" | "levels" | "level" | "settings"
  | "approve" | "start" | "write" | "import" | "messages" | "message";
export type View = MemberView | StaffView;

type Entry = SurfaceNavEntry<View> & { labelKey: MessageKey };

export const SURFACE_NAV = [
  // ── the members' side: its empty path is the community's own page for a visitor, and home for a member ──
  { id: "home", path: "", view: "home", side: "customer", labelKey: "nav.home" },
  { id: "levels", path: "levels", view: "levels", side: "customer", labelKey: "nav.levels" },
  { id: "join", path: "join", view: "join", side: "customer", labelKey: "nav.join" },
  { id: "signin", path: "sign-in", view: "signin", side: "customer", labelKey: "nav.signIn" },
  // Adminium's sign-in link lands at `<side>/c#<token>`.
  { id: "signin-link", path: "c", view: "signin", side: "customer", labelKey: "nav.signIn" },
  { id: "spaces", path: "spaces", view: "spaces", side: "customer", labelKey: "nav.spaces" },
  { id: "write", path: "write", view: "write", side: "customer", labelKey: "nav.write" },
  { id: "replies", path: "replies", view: "replies", side: "customer", labelKey: "nav.replies" },
  { id: "events", path: "events", view: "events", side: "customer", labelKey: "nav.events" },
  { id: "library", path: "library", view: "library", side: "customer", labelKey: "nav.library" },
  { id: "members", path: "members", view: "members", side: "customer", labelKey: "nav.members" },
  { id: "search", path: "search", view: "search", side: "customer", labelKey: "nav.search" },
  { id: "membership", path: "membership", view: "membership", side: "customer", labelKey: "nav.membership" },
  { id: "notices", path: "membership/notices", view: "notices", side: "customer", labelKey: "nav.notices" },
  { id: "account", path: "account", view: "account", side: "customer", labelKey: "nav.you" },
  { id: "decisions", path: "account/decisions", view: "decisions", side: "customer", labelKey: "nav.decisions" },
  { id: "messages", path: "messages", view: "messages", side: "customer", labelKey: "nav.messages" },
  { id: "cancel", path: "cancel", view: "cancel", side: "customer", labelKey: "legal.cancel" },
  { id: "withdraw", path: "withdraw", view: "withdraw", side: "customer", labelKey: "legal.withdraw" },
  { id: "houserules", path: "house-rules", view: "houserules", side: "customer", labelKey: "legal.houseRules" },
  { id: "report", path: "report", view: "report", side: "customer", labelKey: "legal.report" },
  { id: "reported", path: "reported", view: "reported", side: "customer", labelKey: "nav.reported" },
  // ── the team's side: a row is offered in Adminium's sidebar to whoever holds its `requires` ──
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "team.today", requires: "table:@posts:read" },
  { id: "t-spaces", path: "spaces", view: "spaces", side: "staff", icon: "layout-grid", labelKey: "team.spaces", requires: "table:@spaces:read" },
  { id: "t-members", path: "members", view: "members", side: "staff", icon: "users", labelKey: "team.members", requires: "table:@admissions:read" },
  { id: "t-events", path: "events", view: "events", side: "staff", icon: "calendar-days", labelKey: "team.events", requires: "table:@events:read" },
  { id: "t-library", path: "library", view: "library", side: "staff", icon: "library", labelKey: "team.library", requires: "table:@library_items:read" },
  { id: "reports", path: "reports", view: "reports", side: "staff", icon: "flag", labelKey: "team.reports", requires: "table:@reports:read" },
  { id: "t-levels", path: "levels", view: "levels", side: "staff", icon: "layers", labelKey: "team.levels", requires: "table:@levels:read" },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "team.settings", requires: "table:@settings:update" },
  { id: "approve", path: "approve", view: "approve", side: "staff", icon: "door-open", labelKey: "team.approve", requires: "table:@admissions:update" },
  { id: "t-messages", path: "messages", view: "messages", side: "staff", icon: "inbox", labelKey: "team.messages", requires: "table:@threads:read" },
  { id: "t-write", path: "write", view: "write", side: "staff", icon: "megaphone", labelKey: "team.write", requires: "table:@posts:create" },
  { id: "import", path: "import", view: "import", side: "staff", icon: "file-up", labelKey: "team.import", requires: "table:@invite_list:create" },
  { id: "start", path: "start", view: "start", side: "staff", icon: "rocket", labelKey: "team.start", requires: "table:@settings:update" },
] as const satisfies readonly Entry[];

/** A row's id, or a short code, as it stands in an address. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The screens an address with one more part reaches; never in a menu. */
export const SURFACE_PARAMS = [
  { id: "join-code", path: "join", view: "join", side: "customer", rest: ID },
  { id: "pay", path: "pay", view: "pay", side: "customer", rest: ID },
  { id: "legal", path: "legal", view: "legal", side: "customer", rest: ID },
  { id: "space", path: "s", view: "space", side: "customer", rest: ID },
  { id: "post", path: "posts", view: "post", side: "customer", rest: ID },
  { id: "write-in", path: "write", view: "write", side: "customer", rest: ID },
  { id: "event", path: "events", view: "event", side: "customer", rest: ID },
  { id: "item", path: "library", view: "item", side: "customer", rest: ID },
  { id: "card", path: "members", view: "card", side: "customer", rest: ID },
  { id: "message", path: "messages", view: "message", side: "customer", rest: ID },
  { id: "t-space", path: "spaces", view: "space", side: "staff", rest: ID },
  { id: "t-member", path: "members", view: "member", side: "staff", rest: ID },
  { id: "t-event", path: "events", view: "event", side: "staff", rest: ID },
  // One collection of it.
  { id: "t-shelf", path: "library", view: "library", side: "staff", rest: ID },
  { id: "t-report", path: "reports", view: "report", side: "staff", rest: ID },
  { id: "t-level", path: "levels", view: "level", side: "staff", rest: ID },
  { id: "t-settings", path: "settings", view: "settings", side: "staff", rest: ID },
  { id: "t-write-in", path: "write", view: "write", side: "staff", rest: ID },
  { id: "t-message", path: "messages", view: "message", side: "staff", rest: ID },
] as const satisfies readonly SurfaceParamEntry<View>[];
