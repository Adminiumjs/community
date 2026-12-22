/**
 * The members' side: the screen on show, the community, who is signed in and which spaces are theirs, light or dark, and a
 * toast. One store; screens read it with `useApp`.
 */
import type { ReactNode } from "react";

import { communityOf, readMe, readSpaces, type Community, type Me, type Space } from "../data/core/community.ts";
import type { LegalShelf, MemberPort } from "../data/core/port.ts";
import type { MemberView } from "../surface-nav.ts";
import { createStore, useStore } from "./store.ts";

export interface AppState {
  port: MemberPort | null;
  view: MemberView;
  /** The screen's own part of the address (a post's id), or null. */
  rest: string | null;
  /** Where a visitor goes once signed in. */
  after: { view: MemberView; rest: string | null } | null;
  community: Community | null;
  legal: LegalShelf;
  me: Me | null;
  spaces: Space[];
  /** What came since the last visit, once home has counted it. */
  news: number;
  /** The token of a sign-in link the page was opened with, taken once. */
  link: string | null;
  theme: "light" | "dark";
  /** The community can't be reached: said in place of the screen. */
  offline: boolean;
  toast: ReactNode | null;
}
export const EMPTY: Omit<AppState, "port"> = { view: "home", rest: null, after: null, community: null, legal: { version: null, texts: {} }, me: null, spaces: [], news: 0, link: null, theme: "light", offline: false, toast: null };
export const app = createStore<AppState>({ port: null, ...EMPTY });
export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(app, pick);

export const go = (view: MemberView, rest: string | null = null): void => {
  app.set({ view, rest });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const say = (toast: ReactNode): void => app.set({ toast });

/** The community, who is here and what is theirs, read again: at the start, after a sign-in, after Try again. */
export async function refresh(): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    const [[row], me, legal] = await Promise.all([port.page("settings", { limit: 1 }).then((p) => p.rows), readMe(port), port.legal().catch(() => EMPTY.legal)]);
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
/** Counts this visit once a tab, and keeps when the last one was: what is newer than that is new. */
export async function countVisit(): Promise<void> {
  const { port, me } = app.get();
  if (port === null || me === null) return;
  const [person] = (await port.page("people", { limit: 1 })).rows;
  await port.change("me", me.id, { visit: Math.floor(port.now() / 60_000) % 2_000_000_000, ...(typeof person?.["seen_at"] === "string" ? { seen_before: person["seen_at"] } : {}) });
  await refreshMe();
}

/** Send a visitor to the sign-in, and back to where they were once signed in. */
export function signInThen(view: MemberView, rest: string | null = null): void {
  go("signin");
  app.set({ after: { view, rest } });
}
export async function signOut(everywhere: boolean): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  await port.signOut(everywhere);
  app.set({ me: null, spaces: [], news: 0, after: null });
  go("home");
}
