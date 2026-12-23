/** The team's side: the port, the screen on show, the community's own row, whether Adminium frames the page, a toast. */
import type { ReactNode } from "react";

import type { Row } from "../data/core/rows.ts";
import { createStore, useStore } from "../state/store.ts";
import type { StaffView } from "../surface-nav.ts";
import type { TeamPort } from "./port.ts";

export interface TeamState {
  port: TeamPort | null;
  view: StaffView;
  /** The screen's own part of the address (a member's id), or null. */
  rest: string | null;
  /** The page was opened at an address that names nothing here. */
  lost: boolean;
  /** The settings row, or null until the owner's first visit made it. */
  settings: Row | null;
  /** Adminium's sidebar holds the menu, so the app draws none. */
  embedded: boolean;
  theme: "light" | "dark";
  toast: ReactNode | null;
  menuOpen: boolean;
  /** Moves on after each write, so every read on the page is asked again. */
  version: number;
}
export const team = createStore<TeamState>({ port: null, view: "today", rest: null, lost: false, settings: null, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
export const useTeam = <T,>(pick: (s: TeamState) => T): T => useStore(team, pick);

export const goTeam = (view: StaffView, rest: string | null = null): void => {
  team.set({ view, rest, lost: false, menuOpen: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const tell = (toast: ReactNode): void => team.set({ toast });
export const changed = (): void => team.set((s) => ({ version: s.version + 1 }));
