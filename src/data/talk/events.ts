/** Events as a member meets them: what is next, where in its evening an event is, and whether they are coming. */
import { Refused, type MemberPort } from "../core/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";

export const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const startOf = (e: Row): number => Date.parse(String(e["starts_at"]));
/** An event without an end lasts an hour, for whether it is on. */
export const endOf = (e: Row): number => (str(e["ends_at"]) === null ? startOf(e) + HOUR : Date.parse(String(e["ends_at"])));

/**
 * `before` · `open`: the link is there, it has not begun · `on` · `after`: over for less than a day · `past` · `cancelled`.
 */
export type Phase = "before" | "open" | "on" | "after" | "past" | "cancelled";
export function phaseOf(e: Row, now: number): Phase {
  if (e["state"] === "cancelled") return "cancelled";
  if (now >= endOf(e)) return now < endOf(e) + 24 * HOUR ? "after" : "past";
  if (now >= startOf(e)) return "on";
  const from = str(e["link_from"]);
  return e["where_kind"] !== "place" && from !== null && now >= Date.parse(from) ? "open" : "before";
}
export const inCall = (e: Row): boolean => e["where_kind"] !== "place";
/** The link is for everybody, or, where the places are counted, for whoever has one. Adminium hands it to the whole space. */
export const mayCall = (e: Row, coming: boolean): boolean => coming || num(e["places"]) === null;
/** All places taken; no number of places is no end of them. */
export const isFull = (e: Row): boolean => num(e["places"]) !== null && (num(e["coming"]) ?? 0) >= num(e["places"])!;
/**
 * Whether this person can only wait: the places that are free are fewer than those who wait for one, and them. Whoever waits
 * comes before whoever looks later; once there is room for everybody who waits, nobody has to.
 */
export function mustWait(e: Row, waits: boolean): boolean {
  const places = num(e["places"]);
  return places !== null && places - (num(e["coming"]) ?? 0) < (num(e["waiting"]) ?? 0) + (waits ? 0 : 1);
}

export interface EventShelves {
  /** The next one that takes place. */
  next: Row | null;
  /** After it, soonest first. */
  later: Row[];
  /** Newest first. */
  past: Row[];
  /** Cancelled, and it would have been today or later. */
  off: Row[];
}
export function shelvesOf(rows: readonly Row[], now: number): EventShelves {
  const ahead = rows.filter((e) => now < endOf(e)).sort((a, b) => startOf(a) - startOf(b));
  const on = ahead.filter((e) => e["state"] !== "cancelled");
  return { next: on[0] ?? null, later: on.slice(1), past: rows.filter((e) => now >= endOf(e)).sort((a, b) => startOf(b) - startOf(a)), off: ahead.filter((e) => e["state"] === "cancelled") };
}
export const readEvents = async (port: MemberPort, offset = 0): Promise<{ rows: Row[]; more: boolean }> => port.page("events", { offset, limit: 49 });

export type Answer = "coming" | "not_coming" | "waiting";
export interface Reply { id: string; answer: Answer }
export type Replies = ReadonlyMap<string, Reply>;
export async function readReplies(port: MemberPort): Promise<Map<string, Reply>> {
  return new Map((await port.page("event_replies", { limit: 49 })).rows.map((r) => [idOf(r["event_id"]) ?? "", { id: String(r["id"]), answer: r["state"] as Answer }]));
}
/** "full": the last place went while they looked. */
export async function reply(port: MemberPort, event: Row, answer: Answer): Promise<"done" | "full"> {
  const id = String(event["id"]);
  const write = async (held: Reply | undefined) => {
    if (held !== undefined) {
      if (held.answer !== answer) await port.change("change_reply", held.id, { state: answer });
    } else if (answer !== "not_coming") await port.make("event_replies", { space_id: idOf(event["space_id"]), event_id: id, state: answer });
  };
  try {
    await write((await readReplies(port)).get(id));
    return "done";
  } catch (error) {
    if (!(error instanceof Refused) || answer === "not_coming" || error.status === 429 || error.status === 401) throw error;
    const now = (await port.page("events", { limit: 49 })).rows.find((e) => String(e["id"]) === id);
    if (answer === "coming" && now !== undefined && isFull(now)) return "full";
    // Said so in another tab meanwhile: there is one already.
    if ((await readReplies(port)).get(id)?.answer === answer) return "done";
    throw error;
  }
}
/** The link to the call, once Adminium hands it out: an hour before, until a day after. */
export async function callLink(port: MemberPort, eventId: string): Promise<string | null> {
  return str((await port.one("call", eventId))?.["call_link"]);
}
/** What the link opens in, by its address: the well-known ones only. */
export function callService(link: string): string | null {
  const host = (() => { try { return new URL(link).hostname; } catch { return ""; } })();
  const known: [RegExp, string][] = [[/(^|\.)zoom\.(us|com)$/, "Zoom"], [/^meet\.google\.com$/, "Google Meet"], [/(^|\.)teams\.(microsoft|live)\.com$/, "Teams"], [/(^|\.)webex\.com$/, "Webex"], [/(^|\.)whereby\.com$/, "Whereby"], [/^meet\.jit\.si$/, "Jitsi"]];
  return known.find(([re]) => re.test(host))?.[1] ?? null;
}
