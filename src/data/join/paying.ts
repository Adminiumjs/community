/**
 * Ordering a level: looked at again right before, asked for once, and what became of it once they are back from the payment
 * service. What stands on the page of a payment service is not known here; Adminium asks it (`mine`).
 */
import type { PublicMembership } from "@adminiumjs/public-client";

import { readMe } from "../core/community.ts";
import { Refused, type MemberPort } from "../core/port.ts";
import { idOf } from "../core/rows.ts";
import { readMine, stands } from "./membership.ts";
import { canSellBy, wayOf, type Level } from "./offer.ts";

export type Ordered =
  /** To the payment service's page. */
  | { to: "page"; url: string }
  /** It stands already, without a payment now: free days without a card, or a start in fourteen days. */
  | { to: "membership" }
  /** The price or the free days are not what the page said: nothing was ordered. */
  | { to: "changed"; was: Pick<Level, "price" | "trialDays">; now: Pick<Level, "price" | "trialDays"> }
  /** They have this level, or another one that runs. */
  | { to: "have"; mine: PublicMembership }
  | { to: "other"; mine: PublicMembership }
  /** A payment page for another level is still open, and may still be paid. */
  | { to: "open"; mine: PublicMembership }
  /** Not on sale any more. */
  | { to: "gone" }
  | { to: "away" }
  /** The terms or the text on withdrawing are not there to read. */
  | { to: "texts" }
  /** It opens no space. */
  | { to: "empty" }
  /** Not let in, or shut out since the page was opened. */
  | { to: "out" }
  /** They never said that they are of age. */
  | { to: "adult" }
  | { to: "tooMany" }
  /** The terms changed while the page was open. */
  | { to: "terms" };

export interface Order { level: Level; startNow: boolean; legalVersion: string | null; locale: string; /** They know of the open payment page and want this level all the same. */ anyway?: boolean }

/** One press, one order: a second one while the first is on its way is the first. */
const underway = new WeakMap<MemberPort, Promise<Ordered>>();
export function order(port: MemberPort, what: Order): Promise<Ordered> {
  const before = underway.get(port);
  if (before !== undefined) return before;
  const now = place(port, what)
    .catch((error: unknown) => {
      throw refusedOf(error);
    })
    .finally(() => underway.delete(port));
  underway.set(port, now);
  return now;
}
async function place(port: MemberPort, { level, startNow, legalVersion, locale, anyway = false }: Order): Promise<Ordered> {
  const [selling, mine, me, legal, opens] = await Promise.all([port.memberships.available(), readMine(port), readMe(port), port.legal(), port.all("level_spaces")]);
  // Asked again at the press, whatever the page still shows; Adminium's door refuses the same.
  if (!selling.admitted || me === null) return { to: "out" };
  if (!me.adult) return { to: "adult" };
  const same = mine.find((m) => m.plan === level.id && stands(m));
  if (same !== undefined) return { to: "have", mine: same };
  const other = mine.find(stands);
  if (other !== undefined) return { to: "other", mine: other };
  const open = mine.find((m) => m.status === "pending" && m.plan !== level.id);
  if (open !== undefined && !anyway) return { to: "open", mine: open };
  const plan = selling.plans.find((p) => p.key === level.id);
  if (plan === undefined) return { to: "gone" };
  if (!canSellBy(legal)) return { to: "texts" };
  if (!opens.some((o) => idOf(o["level_id"]) === level.id)) return { to: "empty" };
  if (legal.version !== legalVersion) return { to: "terms" };
  const now = { price: Number(plan.amount), trialDays: plan.trialDays };
  if (now.price !== level.price || (now.trialDays !== level.trialDays && level.trialDays !== 0)) return { to: "changed", was: { price: level.price, trialDays: level.trialDays }, now };
  const way = wayOf(selling.ways);
  if (way === null) return { to: "away" };
  const start = async (tries: number): Promise<Ordered> => {
    try {
      const started = await port.memberships.start({ plan: level.id, way, locale, legal: { version: legal.version!, earlyStart: startNow } });
      remember({ id: started.id, levelId: level.id, at: port.now() });
      return started.url === null ? { to: "membership" } : { to: "page", url: started.url };
    } catch (error) {
      const why = refusedOf(error);
      if (!(why instanceof Refused)) throw why;
      if (reasonOf(why) === "already-a-member") {
        const there = (await readMine(port)).find((m) => m.plan === level.id && m.status !== "ended");
        if (there !== undefined && there.status !== "pending") return { to: "have", mine: there };
        // Another tab has asked a moment ago, and its payment page is still being made: a moment later it is this one's page too.
        if (tries < 4) {
          await new Promise((r) => setTimeout(r, 700 * tries));
          return start(tries + 1);
        }
      }
      if (reasonOf(why) === "not-admitted") return { to: "out" };
      if (why.code === "PUBLIC_MEMBERSHIP_REFUSED") return { to: "away" };
      if (why.code.startsWith("LEGAL_VERSION")) return { to: "terms" };
      if (why.status === 429) return { to: "tooMany" };
      if (why.status === 404) return { to: "gone" };
      throw why;
    }
  };
  return start(1);
}
/** Adminium's own client throws its own kind of error from `memberships`; a page knows one kind. */
export function refusedOf(error: unknown): unknown {
  if (error instanceof Refused || typeof error !== "object" || error === null) return error;
  const e = error as { status?: unknown; code?: unknown; message?: string; params?: Record<string, unknown>; retryAfterSeconds?: number | null };
  return typeof e.status === "number" && typeof e.code === "string" ? new Refused(e.status, e.code, e.message ?? e.code, e.params ?? {}, e.retryAfterSeconds ?? null, error) : error;
}
/** Why Adminium said no, by its own word (`already-a-member`, `service-away`, …), or null. */
export const reasonOf = (error: unknown): string | null => {
  const e = refusedOf(error);
  return e instanceof Refused && typeof e.details["reason"] === "string" ? e.details["reason"] : null;
};

/** What a payment page was opened for, kept so the way back leads where they came from. */
export interface Going { id: string; levelId: string; at: number; space?: string | null }
const KEPT = "community-paying";
const LASTS = 86_400_000;
export function remember(going: Going): void {
  try {
    globalThis.localStorage?.setItem(KEPT, JSON.stringify({ ...going, space: going.space ?? readGoing(going.at)?.space ?? null }));
  } catch {
    // no storage: they come back to their membership
  }
}
/** Which space asked for it, said before the order goes out. */
export function comingFrom(space: string | null, now: number): void {
  try {
    if (space === null) globalThis.localStorage?.removeItem(KEPT);
    else globalThis.localStorage?.setItem(KEPT, JSON.stringify({ id: "", levelId: "", at: now, space }));
  } catch {
    // no storage
  }
}
export function readGoing(now: number): Going | null {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEPT) ?? "null") as Going | null;
    return kept === null || typeof kept.at !== "number" || now - kept.at > LASTS ? null : kept;
  } catch {
    return null;
  }
}
export function forgetGoing(): void {
  try {
    globalThis.localStorage?.removeItem(KEPT);
  } catch {
    // nothing was kept
  }
}

/** To the payment service, or on inside the page: the sample has no service to go to. In an object, so a test sees where to. */
export const browser = { leave: (url: string): void => window.location.assign(url) };
