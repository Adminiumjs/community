/**
 * Events as the team keeps them: a draft, on, moved, cancelled, and over by the clock. Who said yes, who waits for a place,
 * and what to tell them.
 */
import { addDays, dayIn, instantIn, timeIn, zoneOr } from "../../i18n/format.ts";
import type { TeamPort } from "../../staff/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";
import { endOf, startOf } from "../talk/events.ts";
import { safeLink } from "../talk/text.ts";
import { eq, oneOf, readFaces, type Face } from "./ask.ts";
import { readPlaces, type Place } from "./spaces.ts";

export const TITLE_MOST = 140;
export const ABOUT_MOST = 5000;
export const PLACE_MOST = 200;
export const WHY_MOST = 300;
export const PAST_PAGE = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type Standing = "draft" | "coming" | "on" | "over" | "cancelled";
export const standingOf = (e: Row, now: number): Standing =>
  e["state"] === "draft" ? "draft" : e["state"] === "cancelled" ? "cancelled" : e["state"] === "over" || now >= endOf(e) ? "over" : now >= startOf(e) ? "on" : "coming";

export interface EventLine { id: string; row: Row; standing: Standing; space: Place | null; /** Something of it stands in the library. */ recorded: boolean }
export interface EventsNow { ahead: EventLine[]; past: EventLine[]; /** All that are over or were cancelled. */ total: number }
/** Drafts and what is to come, soonest first; then what is over, newest first. A cancelled one leaves with its day. */
export async function readEvents(port: TeamPort, most: number): Promise<EventsNow> {
  const now = port.now();
  const line = new Date(now).toISOString();
  const [ahead, drafts, past, places] = await Promise.all([
    port.rows("events", { where: [{ column: "ends_at", op: "gte", value: line }, { column: "state", op: "neq", value: "draft" }], order: "starts_at.asc" }),
    port.rows("events", { where: [eq("state", "draft")], order: "starts_at.asc" }),
    port.page("events", { where: [{ column: "ends_at", op: "lt", value: line }, { column: "state", op: "neq", value: "draft" }], order: "starts_at.desc,id.desc", limit: most }),
    readPlaces(port),
  ]);
  const items = await port.rows("library_items", { where: [oneOf("event_id", past.rows.map((e) => e["id"]))] });
  const shown = (row: Row): EventLine => ({ id: String(row["id"]), row, standing: standingOf(row, now), space: places.find((p) => p.id === idOf(row["space_id"])) ?? null, recorded: items.some((i) => idOf(i["event_id"]) === String(row["id"])) });
  return { ahead: [...drafts, ...ahead].map(shown).sort((a, b) => startOf(a.row) - startOf(b.row)), past: past.rows.map(shown), total: past.total };
}

export interface Comer extends Face { replyId: string; since: string }
export interface EventWhole extends EventLine {
  coming: Comer[];
  /** Whoever has waited longest first; a yes in between starts the wait anew. */
  waiting: Comer[];
  /** Places left; null: no limit. */
  free: number | null;
}
export async function readEvent(port: TeamPort, id: string): Promise<EventWhole | null> {
  const [[row], places, replies, items] = await Promise.all([
    port.rows("events", { where: [eq("id", id)], most: 1 }), readPlaces(port),
    port.rows("event_replies", { where: [eq("event_id", id), oneOf("state", ["coming", "waiting"])], order: "created_at.asc" }), port.rows("library_items", { where: [eq("event_id", id)] }),
  ]);
  if (row === undefined) return null;
  const faces = await readFaces(port, replies.map((r) => idOf(r["person_id"])));
  const of = (state: string) => replies.filter((r) => r["state"] === state).flatMap((r): Comer[] => {
    const face = faces.get(String(r["person_id"]));
    return face === undefined ? [] : [{ id: face.id, name: face.name, email: face.email, picture: face.picture, replyId: String(r["id"]), since: (state === "waiting" ? str(r["waiting_since"]) : null) ?? String(r["created_at"]) }];
  }).sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  const most = num(row["places"]);
  return { id, row, standing: standingOf(row, port.now()), space: places.find((p) => p.id === idOf(row["space_id"])) ?? null, recorded: items.length > 0, coming: of("coming"), waiting: of("waiting"), free: most === null ? null : Math.max(0, most - (num(row["coming"]) ?? 0)) };
}
/** Gives somebody who waits a place, or takes them off the list. Who gets one is told by mail. */
export const givePlace = async (port: TeamPort, replyId: string, on: boolean): Promise<void> => void (await port.update("event_replies", replyId, { state: on ? "coming" : "not_coming" }));

export interface EventDraft {
  title: string;
  body: string;
  day: string;
  from: string;
  until: string;
  kind: "call" | "place";
  place: string;
  link: string;
  places: string;
  spaceId: string;
  hostId: string;
  onShop: boolean;
}
/** A new one, a week from now in the evening, in the first space that is there for events. */
export function newEvent(port: TeamPort, spaces: readonly Place[], hostId: string | null): EventDraft {
  const fit = spaces.filter((s) => s.open);
  const space = fit.find((s) => s.kind === "events") ?? fit.find((s) => s.access === "all") ?? fit[0];
  return { title: "", body: "", day: addDays(dayIn(new Date(port.now()).toISOString(), port.zone()), 7), from: "18:00", until: "19:30", kind: "call", place: "", link: "", places: "", spaceId: space?.id ?? "", hostId: hostId ?? "", onShop: false };
}
export function draftOf(e: Row, zone: string): EventDraft {
  const [start, end] = [String(e["starts_at"]), String(e["ends_at"])];
  return {
    title: str(e["title"]) ?? "", body: str(e["body"]) ?? "", day: dayIn(start, zone), from: timeIn(start, zone), until: timeIn(end, zone), kind: e["where_kind"] === "place" ? "place" : "call",
    place: str(e["place"]) ?? "", link: str(e["call_link"]) ?? "", places: num(e["places"]) === null ? "" : String(num(e["places"])), spaceId: idOf(e["space_id"]) ?? "", hostId: idOf(e["team_id"]) ?? "", onShop: yes(e["on_shop"]),
  };
}
/** When it begins and ends. An end before the beginning is after midnight. */
export function momentsOf(d: Pick<EventDraft, "day" | "from" | "until">, zone: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.day) || !/^\d{2}:\d{2}$/.test(d.from) || !/^\d{2}:\d{2}$/.test(d.until)) return null;
  return { start: instantIn(d.day, d.from, zone), end: instantIn(d.until > d.from ? d.day : addDays(d.day, 1), d.until, zone) };
}
export type Wrong = "title" | "time" | "past" | "link" | "place" | "places" | "space";
/** What keeps it from being saved; `published`: what keeps it from being on. */
export function problemsOf(d: EventDraft, port: Pick<TeamPort, "now" | "zone">, published: boolean, coming = 0): Set<Wrong> {
  const out = new Set<Wrong>();
  const at = momentsOf(d, port.zone());
  if (d.title.trim() === "") out.add("title");
  if (d.spaceId === "") out.add("space");
  if (at === null) out.add("time");
  else if (published && Date.parse(at.start) <= port.now()) out.add("past");
  if (d.kind === "call" && d.link.trim() !== "" && safeLink(d.link) === null) out.add("link");
  if (published && d.kind === "place" && d.place.trim() === "") out.add("place");
  if (d.places.trim() !== "" && (!/^\d{1,6}$/.test(d.places.trim()) || Number(d.places) < Math.max(1, coming) || Number(d.places) > 100_000)) out.add("places");
  return out;
}
const text = (v: string): string | null => (v.trim() === "" ? null : v.trim());
const words = (d: EventDraft): Row => ({ title: d.title.trim(), body: text(d.body), places: text(d.places) === null ? null : Number(d.places), team_id: d.hostId === "" ? null : d.hostId, call_link: d.kind === "call" ? text(d.link) : null });
const all = (d: EventDraft, zone: string): Row => {
  const at = momentsOf(d, zone)!;
  return { ...words(d), space_id: d.spaceId, starts_at: at.start, ends_at: at.end, where_kind: d.kind, place: d.kind === "place" ? text(d.place) : null };
};
/** Writes a draft. */
export async function saveDraft(port: TeamPort, id: string | null, d: EventDraft, onShop: boolean): Promise<string> {
  const values = { ...all(d, port.zone()), on_shop: onShop };
  if (id === null) return String((await port.create("events", values))["id"]);
  await port.update("events", id, values);
  return id;
}
export const publish = async (port: TeamPort, id: string): Promise<void> => void (await port.update("events", id, { state: "published" }));
/** What may still be changed once people said yes, without moving it: words, places, the link, the host. */
export const saveWords = async (port: TeamPort, id: string, d: EventDraft, onShop: boolean): Promise<void> => void (await port.update("events", id, { ...words(d), on_shop: onShop }));
/** After it is over: only what is written about it. */
export const saveAfter = async (port: TeamPort, id: string, d: Pick<EventDraft, "title" | "body">): Promise<void> => void (await port.update("events", id, { title: d.title.trim(), body: text(d.body) }));
/** Whoever said yes gets a mail when it begins at another time or is somewhere else; when only its end changes, nobody does. */
export function tellsPeople(e: Row, d: EventDraft, zone: string): boolean {
  const at = momentsOf(d, zone);
  return at !== null && (Date.parse(at.start) !== startOf(e) || (d.kind === "place" ? text(d.place) : null) !== str(e["place"]));
}
export async function moveEvent(port: TeamPort, id: string, d: EventDraft, why: string): Promise<void> {
  const { title: _t, body: _b, places: _p, team_id: _h, space_id: _s, ...where } = all(d, port.zone());
  await port.update("events", id, { ...where, move_note: text(why) });
}
export const cancelEvent = async (port: TeamPort, id: string, why: string): Promise<void> => void (await port.update("events", id, { state: "cancelled", cancel_note: text(why) }));
export const dropDraft = (port: TeamPort, id: string): Promise<void> => port.remove("events", id);

/** Two hours before, or a day: a call nobody can join yet. */
export const lacksLink = (e: Row, now: number): boolean => e["where_kind"] !== "place" && str(e["call_link"]) === null && e["state"] === "published" && now < endOf(e) && startOf(e) - now <= DAY;

/** The clocks of the people who were here last, other than the community's: the three most of them have. */
export async function readZones(port: TeamPort): Promise<string[]> {
  const { rows } = await port.page("people", { where: [{ column: "time_zone", op: "not_null" }], order: "seen_at.desc,id.asc", limit: 200 });
  const counts = new Map<string, number>();
  for (const zone of rows.map((r) => zoneOr(str(r["time_zone"])))) if (zone !== null && zone !== port.zone()) counts.set(zone, (counts.get(zone) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([zone]) => zone);
}
/** "New York", of "America/New_York". */
export const cityOf = (zone: string): string => (zone.split("/").at(-1) ?? zone).replaceAll("_", " ");
