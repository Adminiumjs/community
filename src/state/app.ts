/**
 * The members' side: the screen on show, the community, who is signed in and which spaces are theirs, light or dark, and a
 * toast. One store; screens read it with `useApp`.
 */
import type { ReactNode } from "react";

import { communityOf, readMe, readSpaces, type Community, type Me, type Space } from "../data/core/community.ts";
import type { LegalShelf, MemberPort } from "../data/core/port.ts";
import { startVisit } from "../data/core/visit.ts";
import type { MemberView } from "../surface-nav.ts";
import { createStore, useStore } from "./store.ts";

export interface AppState {
  port: MemberPort | null;
  view: MemberView;
  /** The screen's own part of the address (a post's id), or null. */
  rest: string | null;
  /** The page was opened at an address that names nothing here. */
  lost: boolean;
  /** Where a visitor goes once signed in. */
  after: { view: MemberView; rest: string | null } | null;
  community: Community | null;
  legal: LegalShelf;
  me: Me | null;
  spaces: Space[];
  /** What came since the last visit, once home has counted it. */
  news: number;
  /** The spaces with something new since then, by number; home sets it with `news`. */
  fresh: ReadonlySet<string>;
  /** Their sign-in ran out while the page was open: the sign-in says so. */
  lapsed: boolean;
  /** The token of a sign-in link the page was opened with, taken once. */
  link: string | null;
  theme: "light" | "dark";
  /** The community can't be reached: said in place of the screen. */
  offline: boolean;
  toast: ReactNode | null;
}
export const EMPTY: Omit<AppState, "port"> = { view: "home", rest: null, lost: false, after: null, community: null, legal: { version: null, texts: {} }, me: null, spaces: [], news: 0, fresh: new Set(), lapsed: false, link: null, theme: "light", offline: false, toast: null };
export const app = createStore<AppState>({ port: null, ...EMPTY });
export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(app, pick);

export const go = (view: MemberView, rest: string | null = null): void => {
  app.set({ view, rest, lost: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const say = (toast: ReactNode): void => app.set({ toast });

/**
 * The community, who is here and what is theirs, read again: at the start, after a sign-in, after Try again. A visit is counted
 * first, whichever page was opened: `seenBefore` is then when they were here the time before.
 */
export async function refresh(): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    const [[row], me, legal] = await Promise.all([port.page("settings", { limit: 1 }).then((p) => p.rows), startVisit(port).catch(() => false).then(() => readMe(port)), port.legal().catch(() => EMPTY.legal)]);
    app.set({ community: communityOf(port, row ?? {}), me, legal, spaces: await readSpaces(port, me), offline: false });
  } catch {
    app.set({ offline: true });
  }
}
/** Oneself and one's spaces again, after something changed: joining, paying, a pause. */
export async function refreshMe(): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    const me = await readMe(port);
    app.set({ me, spaces: await readSpaces(port, me) });
  } catch {
    app.set({ offline: true });
  }
}

/** Send a visitor to the sign-in, and back to where they were once signed in. */
export function signInThen(view: MemberView, rest: string | null = null): void {
  go("signin");
  app.set({ after: { view, rest } });
}
/** The sign-in is over, and not by their wish: nothing of the community stays on the screen, and they come back to where they were. */
export function lapse(): void {
  const { me, view, rest } = app.get();
  if (me === null) return;
  app.set({ me: null, spaces: [], news: 0, fresh: new Set(), lapsed: true });
  signInThen(view, rest);
}
export async function signOut(everywhere: boolean): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  await port.signOut(everywhere);
  app.set({ me: null, spaces: [], news: 0, fresh: new Set(), after: null, lapsed: false });
  go("home");
}
