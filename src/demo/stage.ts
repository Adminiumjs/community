/**
 * Who is looking, and at what: a visitor, a member or somebody of the team, over one made-up community held in this page.
 * Everything goes through the ports the real app uses.
 *
 * Demo build only.
 */
import type { MemberPort } from "../data/core/port.ts";
import { PICTURES } from "../dev/open-sample.ts";
import { SAMPLE_NOW, SAMPLE_ZONE } from "../data/sample/harbour.ts";
import { sampleMember, sampleTeam, World } from "../data/sample/memory.ts";
import { forgetMemory } from "../data/talk/drafts.ts";
import { dayIn, formatFor } from "../i18n/format.ts";
import { languageStore } from "../i18n/locale.ts";
import { enter } from "../staff/enter.ts";
import { changed, goTeam, team } from "../staff/state.ts";
import { app, EMPTY, go, refresh } from "../state/app.ts";
import { createStore, useStore } from "../state/store.ts";
import type { MemberView, StaffView } from "../surface-nav.ts";
import { keepUp } from "./clock.ts";
import { storyOf, type MemberId, type Side, type TeamId } from "./stories.ts";

/** Whose side is on show. On the members' side it is whoever is signed in there, by the page's own sign-in too. */
export type Eyes = { side: "member" } | { side: "team"; id: TeamId };
/** What the made-up payment page is asked for. */
export interface Paying { level: string; today: number; after: number; freeDays: number; period: string }
export interface Stage {
  eyes: Eyes;
  story: string | null;
  open: "who" | "stories" | null;
  paying: Paying | null;
  /** Moves on when a screen is to be drawn afresh. */
  turn: number;
  /** Moves on when the community itself is another one. */
  made: number;
}
export const stage = createStore<Stage>({ eyes: { side: "member" }, story: null, open: null, paying: null, turn: 0, made: 0 });
export const useStage = <T,>(pick: (s: Stage) => T): T => useStore(stage, pick);

let world: World | null = null;
export const theWorld = (): World => world!;
/** The port of whoever a visitor signed in as by themselves: they are somebody, and can be gone back to. */
let own: MemberPort | null = null;

// ── the payment page ──
let paid: ((yes: boolean) => void) | null = null;
export function answerPayment(yes: boolean): void {
  const say = paid;
  paid = null;
  stage.set({ paying: null });
  say?.(yes);
}
/** In the real app the payment service's own page opens here. In the demo a sheet says so and asks what would have happened. */
function withPaymentPage(port: MemberPort): MemberPort {
  return {
    ...port,
    memberships: {
      ...port.memberships,
      start: async (input) => {
        const plan = (await port.memberships.available()).plans.find((p) => p.key === input.plan);
        // What cannot be ordered is said by the community itself, before anybody is asked for money.
        const stands = (await port.memberships.mine()).memberships.some((m) => m.plan === input.plan && m.status !== "ended" && m.status !== "pending");
        if (plan === undefined || stands) return port.memberships.start(input);
        answerPayment(false);
        const yes = await new Promise<boolean>((resolve) => {
          paid = resolve;
          const fee = Number(plan.joiningFee ?? 0);
          stage.set({ paying: { level: plan.name, today: plan.trialDays > 0 ? fee : Number(plan.amount) + fee, after: Number(plan.amount), freeDays: plan.trialDays, period: plan.period } });
        });
        if (yes) return port.memberships.start(input);
        const left = sampleMember({ world: theWorld(), pay: { stops: true } });
        await left.enter({ email: app.get().me?.email ?? "", code: "000000" }, false);
        return left.memberships.start(input);
      },
    },
  };
}

// ── whose eyes ──
export async function asMember(id: MemberId | null, view: MemberView = "home", rest: string | null = null): Promise<void> {
  await sitDown(withPaymentPage(sampleMember({ world: theWorld(), as: id, pictures: PICTURES })), view, rest);
}
async function sitDown(port: MemberPort, view: MemberView, rest: string | null): Promise<void> {
  keepOwn();
  answerPayment(false);
  app.set({ ...EMPTY, theme: themeNow(), port });
  go(view, rest);
  await refresh();
  stage.set((s) => ({ eyes: { side: "member" }, open: null, turn: s.turn + 1 }));
}
/** Whoever came in by the page's own sign-in is kept, to be gone back to. */
function keepOwn(): void {
  const { port, me } = app.get();
  if (port !== null && me !== null && newcomer(me.id)) own = port;
}
const newcomer = (personId: string): boolean => {
  const label = world?.list("people").find((p) => theWorld().idOf(p["@label"]!) === personId)?.["@label"];
  return label !== undefined && !label.startsWith("person:");
};
/** The name of whoever joined in this demo, once somebody did. */
export function newcomerName(): string | null {
  keepOwn();
  if (own === null || !own.signedIn()) return null;
  const made = theWorld().list("people").filter((p) => !p["@label"]!.startsWith("person:")).at(-1);
  if (made === undefined) return null;
  const card = theWorld().list("profiles").find((c) => c["person_id"] === `→${made["@label"]!}`);
  return String(card?.["name"] ?? made["name"] ?? made["email"] ?? "");
}
export const asNewcomer = (view: MemberView = "home"): Promise<void> => sitDown(own!, view, null);

export async function asTeam(id: TeamId, view: StaffView = "today", rest: string | null = null): Promise<void> {
  keepOwn();
  answerPayment(false);
  const port = sampleTeam({ world: theWorld(), as: id, pictures: PICTURES });
  // Nobody signs in on this side: whoever leaves picks whose eyes come next.
  team.set({ port: { ...port, signOut: async () => stage.set({ open: "who" }) }, toast: null, menuOpen: false, embedded: false });
  await enter(port);
  goTeam(view, rest);
  changed();
  stage.set((s) => ({ eyes: { side: "team", id }, open: null, turn: s.turn + 1 }));
}
/** A name of the sample, by its key. */
export const memberName = (id: MemberId): string => String(theWorld().list("people").find((p) => p["@label"] === `person:${id}`)?.["name"] ?? "");
export const teamName = (id: TeamId): string => String(theWorld().list("team").find((p) => p["@label"] === `team:${id}`)?.["name"] ?? "");

// ── stories ──
export const nameOf = (side: Side): string | null => ("team" in side ? teamName(side.team) : side.as === null ? null : memberName(side.as));
export async function tellStory(id: string, n: 0 | 1 = 0): Promise<void> {
  const story = storyOf(id);
  if (story === null) return;
  const side = story.sides[n];
  const rest = side.rest?.(theWorld()) ?? null;
  stage.set({ story: id });
  if ("team" in side) return asTeam(side.team, side.view, rest);
  // Whoever joined already is not a visitor any more.
  if (side.as === null && newcomerName() !== null) return asNewcomer("membership");
  return asMember(side.as, side.view, rest);
}
/** Which side of the story on show this is. */
export const sideNow = (id: string): 0 | 1 => {
  const [first] = storyOf(id)!.sides;
  return "team" in first === (stage.get().eyes.side === "team") ? 0 : 1;
};
/** The community's clock, on to the moment a story is worth seeing at. */
export async function skipTo(moment: number): Promise<void> {
  const w = theWorld();
  if (moment <= w.now) return;
  w.now = moment;
  w.tick();
  keepUp(w);
  await look();
}
/** Everything on show, read again. */
async function look(): Promise<void> {
  if (stage.get().eyes.side === "team") changed();
  else await refresh();
  stage.set((s) => ({ turn: s.turn + 1 }));
}

// ── the light, the clock, a new start ──
export const themeNow = (): "light" | "dark" => team.get().theme;
export function setTheme(theme: "light" | "dark"): void {
  team.set({ theme });
  app.set({ theme });
}
export const when = (moment: number): string => formatFor(languageStore.get().language, SAMPLE_ZONE, "EUR").when(new Date(moment).toISOString());

/** What somebody typed goes with the community they typed it into: nothing of it stays on the device but the language. */
function forget(): void {
  forgetMemory();
  try {
    for (const key of Object.keys(localStorage)) if (key === "community-paying" || key === "community-joining" || key.startsWith("community.draft.")) localStorage.removeItem(key);
  } catch {
    // No storage: nothing was kept.
  }
}
/** The day the page was asked to play; none for today. */
let asked: string | undefined;
/** The first state again: Jonas at home, on this very day. The language and the light stay. */
export async function startOver(day = asked): Promise<void> {
  asked = day;
  forget();
  own = null;
  const today = day ?? dayIn(new Date().toISOString(), SAMPLE_ZONE);
  world = new World({ days: Math.round((Date.parse(today) - Date.parse(SAMPLE_NOW.slice(0, 10))) / 86_400_000) });
  app.set({ ...EMPTY, port: null, theme: themeNow() });
  team.set({ port: null, settings: null });
  stage.set((s) => ({ story: null, open: null, made: s.made + 1 }));
  await asMember("jonas");
}
