/** Saying that something is wrong: from outside with no account, and from inside with the post already named. */
import type { REPORT_REASONS } from "../../manifest/tables/order.ts";
import { readCards } from "../core/cards.ts";
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";

export type Reason = keyof typeof REPORT_REASONS;
export type Target = "post" | "comment" | "card";
/** What somebody from outside is asked, and what somebody from inside: the board's order. */
export const OUTSIDE: readonly Reason[] = ["illegal", "intimate", "copyright", "about_me", "other"];
export const INSIDE: readonly Reason[] = ["illegal", "intimate", "copyright", "about_me", "rude", "spam", "off_topic", "other"];
export const NOTE_MOST = 2000;
export const LINK_MOST = 500;
/** An intimate picture has its own time, whatever the owner set for the rest. */
export const INTIMATE_HOURS = 48;
const DAY = 86_400_000;

/** How many days the team gives itself. The community's own page says it once Adminium hands the number out. */
export async function decideWithin(port: MemberPort): Promise<number> {
  const [row] = (await port.page("settings", { limit: 1 })).rows;
  return num(row?.["report_days"]) ?? 7;
}
/** Until when somebody decides, counted from now. */
export const decideBy = (now: number, reason: Reason, days: number): string => new Date(now + (reason === "intimate" ? INTIMATE_HOURS * 3_600_000 : days * DAY)).toISOString();

export interface FromOutside { link: string; reason: Reason; note: string; name: string; email: string; language: string }
export type Missing = "link" | "reason" | "note" | "email" | "true";
/** What the form still needs. An address is asked for so that somebody can answer; for an intimate picture nobody has to give one. */
export function missingIn(form: Omit<FromOutside, "reason" | "language"> & { reason: Reason | null; honest: boolean }): Missing[] {
  const email = form.email.trim();
  return [
    ...(form.link.trim() === "" ? ["link" as const] : []),
    ...(form.reason === null ? ["reason" as const] : []),
    ...(form.note.trim() === "" && form.reason !== "intimate" ? ["note" as const] : []),
    ...((email === "" ? form.reason !== "intimate" : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ? ["email" as const] : []),
    ...(form.honest ? [] : ["true" as const]),
  ];
}
const text = (v: string, most: number): string | null => (v.trim() === "" ? null : v.trim().slice(0, most));
export async function sendFromOutside(port: MemberPort, form: FromOutside): Promise<string> {
  const row = await port.make("report_outside", {
    link: text(form.link, LINK_MOST), reason: form.reason, good_faith: true, language: form.language,
    ...Object.fromEntries(Object.entries({ note: text(form.note, NOTE_MOST), reporter_name: text(form.name, 80), reporter_email: text(form.email.toLowerCase(), 254) }).filter(([, v]) => v !== null)),
  });
  return str(row["ref"]) ?? "";
}

export interface About { target: Target; id: string; spaceId: string }
export async function sendFromInside(port: MemberPort, about: About, reason: Reason, note: string): Promise<string> {
  const column = { post: "post_id", comment: "comment_id", card: "profile_id" }[about.target];
  const row = await port.make("report", { space_id: about.spaceId, target: about.target, [column]: about.id, reason, ...(text(note, NOTE_MOST) === null ? {} : { note: text(note, NOTE_MOST) }) });
  return str(row["ref"]) ?? "";
}
export interface Whose { name: string | null; cardId: string | null; team: boolean }
/** Whose post, answer or card it is, for the words over the sheet. What can't be found has no name and can be reported all the same. */
export async function whose(port: MemberPort, about: About): Promise<Whose> {
  const none: Whose = { name: null, cardId: null, team: false };
  if (about.target === "card") {
    const card = (await readCards(port, [about.id])).byCard(about.id);
    return card === null ? none : { name: card.name, cardId: card.cardId, team: false };
  }
  const find = async (): Promise<Row | null> => (about.target === "post" ? port.one("one_post", about.id) : ((await port.page("comments", { limit: 99 })).rows.find((r) => idOf(r["id"]) === about.id) ?? null));
  const row = await find().catch(() => null);
  if (row === null) return none;
  const { name, cardId, team } = (await readCards(port, [idOf(row["card_id"])])).of(row);
  return { name, cardId, team };
}
/** The names of whoever decides here. */
export const deciders = async (port: MemberPort): Promise<string[]> => (await port.all("team")).flatMap((r) => str(r["name"]) ?? []);
