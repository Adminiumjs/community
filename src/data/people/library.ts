/**
 * The library as the team keeps it: collections, each in one space, and what stands in them. A thing without a day of
 * publishing is a draft, and only the team sees it.
 */
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import type { TeamPort } from "../../staff/port.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { filmOf } from "../talk/film.ts";
import type { ItemKind } from "../talk/library.ts";
import { safeLink } from "../talk/text.ts";
import { FILE_BYTES, MIB, type NotTaken } from "../talk/upload.ts";
import { eq, like, oneOf } from "./ask.ts";
import { readPlaces, type Place } from "./spaces.ts";

export type { ItemKind };
export const TITLE_MOST = 140;
export const SHELF_MOST = 120;
export const ABOUT_MOST = 1000;
export const FILE_TYPES = ".pdf,.docx,.xlsx,.pptx,.zip";
export const FILM_TYPES = ".mp4,.webm";
export const SOUND_TYPES = ".mp3,.m4a,.wav";
export const CAPTION_TYPES = ".vtt";
const FILM_BYTES = 100 * MIB;

export interface Item {
  id: string;
  title: string;
  about: string;
  kind: ItemKind;
  picture: string | null;
  position: number;
  /** On the shelf; false: a draft. */
  published: boolean;
  until: string | null;
  /** Shown once, and its last day is over. */
  past: boolean;
  /** A film nobody wrote captions for. */
  noCaptions: boolean;
  row: Row;
}
export interface Shelf { id: string; title: string; about: string; space: Place | null; position: number; active: boolean; items: Item[] }
export interface LibraryNow { shelves: Shelf[]; places: Place[] }

const byPlace = <T extends { position: number; id: string }>(a: T, b: T) => a.position - b.position || Number(a.id) - Number(b.id);
export async function readLibrary(port: TeamPort): Promise<LibraryNow> {
  const [collections, items, places] = await Promise.all([port.rows("collections"), port.rows("library_items"), readPlaces(port)]);
  const now = port.now();
  const shown = items.map((r): Item & { shelf: string | null } => ({
    id: String(r["id"]), row: r, shelf: idOf(r["collection_id"]), title: str(r["title"]) ?? "", about: str(r["about"]) ?? "", kind: (str(r["kind"]) as ItemKind | null) ?? "link", picture: filesOf(r["picture"])[0]?.id ?? null, position: num(r["position"]) ?? 0,
    published: str(r["published_at"]) !== null, until: str(r["until"]), past: str(r["until"]) !== null && Date.parse(String(r["until"])) <= now, noCaptions: r["kind"] === "film" && filesOf(r["captions"]).length === 0,
  }));
  return {
    places,
    shelves: collections.map((c): Shelf => ({ id: String(c["id"]), title: str(c["title"]) ?? "", about: str(c["about"]) ?? "", space: places.find((p) => p.id === idOf(c["space_id"])) ?? null, position: num(c["position"]) ?? 0, active: yes(c["active"]), items: shown.filter((i) => i.shelf === String(c["id"])).sort(byPlace) })).sort(byPlace),
  };
}

export interface ShelfDraft { title: string; about: string; spaceId: string; active: boolean }
/** Where a new collection stands: the space that is there for it, else the first everybody sees. */
export const homeOf = (places: readonly Place[]): string => {
  const open = places.filter((p) => p.open);
  return (open.find((p) => p.kind === "library") ?? open.find((p) => p.access === "all") ?? open[0])?.id ?? "";
};
const text = (v: string): string | null => (v.trim() === "" ? null : v.trim());
export async function saveShelf(port: TeamPort, shelf: Shelf | null, d: ShelfDraft, position = 0): Promise<string> {
  if (shelf === null) return String((await port.create("collections", { title: d.title.trim(), about: text(d.about), space_id: d.spaceId, active: d.active, position }))["id"]);
  // What stands in it stands in its space, so a collection moves only while it is empty.
  await port.update("collections", shelf.id, { title: d.title.trim(), about: text(d.about), active: d.active, ...(shelf.items.length === 0 ? { space_id: d.spaceId } : {}) });
  return shelf.id;
}
export const dropShelf = (port: TeamPort, id: string): Promise<void> => port.remove("collections", id);

export interface ItemDraft {
  kind: ItemKind;
  title: string;
  about: string;
  link: string;
  filmLink: string;
  postId: string | null;
  eventId: string;
  /** The last day it is shown; empty: for good. */
  until: string;
  /** What to write into each file's column: undefined leaves it, null takes it away. */
  picture?: string | null;
  file?: string | null;
  film?: string | null;
  sound?: string | null;
  captions?: string | null;
}
export const newItem = (kind: ItemKind, event: Row | null): ItemDraft => ({ kind, title: str(event?.["title"]) ?? "", about: "", link: "", filmLink: "", postId: null, eventId: event === null ? "" : String(event["id"]), until: "" });
export const itemDraft = (r: Row, zone: string): ItemDraft => ({
  kind: (str(r["kind"]) as ItemKind | null) ?? "link", title: str(r["title"]) ?? "", about: str(r["about"]) ?? "", link: str(r["link"]) ?? "", filmLink: str(r["film_link"]) ?? "",
  postId: idOf(r["post_id"]), eventId: idOf(r["event_id"]) ?? "", until: str(r["until"]) === null ? "" : dayIn(String(r["until"]), zone),
});
export type Lacks = "title" | "link" | "film" | "file" | "post";
export function lacks(d: ItemDraft, row: Row | null): Set<Lacks> {
  const out = new Set<Lacks>();
  const file = (column: "file" | "film" | "sound") => (d[column] === undefined ? (filesOf(row?.[column])[0]?.id ?? null) : d[column]);
  if (d.title.trim() === "") out.add("title");
  if (d.kind === "link" && safeLink(d.link) === null) out.add("link");
  if (d.kind === "film_link" && filmOf(d.filmLink) === null) out.add("film");
  if ((d.kind === "file" || d.kind === "film" || d.kind === "sound") && file(d.kind) === null) out.add("file");
  if (d.kind === "post" && d.postId === null) out.add("post");
  return out;
}
const isNow = (port: TeamPort) => new Date(port.now()).toISOString();
/** `publish`: on the shelf from now; undefined leaves it as it is. Those who said yes to its event hear of it then. */
export async function saveItem(port: TeamPort, item: Row | null, shelf: { id: string; spaceId: string; last: number }, d: ItemDraft, publish?: boolean): Promise<string> {
  const files = Object.fromEntries((["picture", "file", "film", "sound", "captions"] as const).flatMap((c) => (d[c] === undefined ? [] : [[c, d[c]]])));
  const values: Row = {
    title: d.title.trim(), about: text(d.about), kind: d.kind, link: d.kind === "link" ? d.link.trim() : null, film_link: d.kind === "film_link" ? d.filmLink.trim() : null, post_id: d.kind === "post" ? d.postId : null,
    event_id: d.kind === "post" || d.eventId === "" ? null : d.eventId, until: d.until === "" ? null : instantIn(d.until, "23:59", port.zone()), ...files, ...(publish === undefined ? {} : { published_at: publish ? isNow(port) : null }),
  };
  if (item === null) return String((await port.create("library_items", { ...values, collection_id: shelf.id, space_id: shelf.spaceId, position: shelf.last + 1 }))["id"]);
  await port.update("library_items", String(item["id"]), values);
  return String(item["id"]);
}
export async function publishItems(port: TeamPort, ids: readonly string[]): Promise<void> {
  const at = isNow(port);
  for (const id of ids) await port.update("library_items", id, { published_at: at });
}
export const dropItem = (port: TeamPort, id: string): Promise<void> => port.remove("library_items", id);
/** One place up or down. Places may be equal, so the whole order is written where it differs. */
export async function moveTo(port: TeamPort, table: "collections" | "library_items", order: readonly { id: string; position: number }[], id: string, by: -1 | 1): Promise<void> {
  const next = [...order];
  const at = next.findIndex((x) => x.id === id);
  if (at < 0 || next[at + by] === undefined) return;
  [next[at], next[at + by]] = [next[at + by]!, next[at]!];
  for (const [i, x] of next.entries()) if (x.position !== i + 1) await port.update(table, x.id, { position: i + 1 });
}

const ending = (name: string) => `.${/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ""}`;
/** Looked at before it goes up. */
export function wrongFile(file: File, column: "file" | "film" | "sound" | "captions"): NotTaken | null {
  const [types, most] = column === "file" ? [FILE_TYPES, FILE_BYTES] : column === "film" ? [FILM_TYPES, FILM_BYTES] : column === "sound" ? [SOUND_TYPES, FILM_BYTES] : [CAPTION_TYPES, 5 * MIB];
  if (!types.split(",").includes(ending(file.name))) return { why: "kind" };
  return file.size > most ? { why: "large", mb: Math.ceil((file.size / MIB) * 10) / 10 } : null;
}
export interface Found { id: string; title: string; at: string; spaceId: string }
/** Posts to put on a shelf, newest first; with a word typed, those that have it. */
export async function findPosts(port: TeamPort, typed: string): Promise<Found[]> {
  const value = like(typed);
  const { rows } = await port.page("posts", { where: [eq("state", "shown")], ...(typed.trim() === "" ? {} : { any: [{ column: "title", op: "ilike" as const, value }, { column: "body", op: "ilike" as const, value }] }), order: "created_at.desc,id.desc", limit: 12 });
  return rows.map(foundOf);
}
const foundOf = (r: Row): Found => ({ id: String(r["id"]), title: (str(r["title"]) ?? str(r["body"]) ?? "").replace(/\s+/g, " ").slice(0, 140), at: String(r["created_at"]), spaceId: String(r["space_id"]) });
export const readFound = async (port: TeamPort, id: string): Promise<Found | null> => (await port.rows("posts", { where: [eq("id", id)], most: 1 })).map(foundOf)[0] ?? null;
/** Events something may be the recording of: those of the last year that are over, newest first. */
export async function eventsOver(port: TeamPort): Promise<{ id: string; title: string; at: string }[]> {
  const today = dayIn(isNow(port), port.zone());
  const rows = await port.rows("events", { where: [oneOf("state", ["published", "over"]), { column: "starts_at", op: "lt", value: isNow(port) }, { column: "starts_at", op: "gte", value: instantIn(addDays(today, -365), "00:00", port.zone()) }], order: "starts_at.desc", most: 60 });
  return rows.map((r) => ({ id: String(r["id"]), title: str(r["title"]) ?? "", at: String(r["starts_at"]) }));
}
