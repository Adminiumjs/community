/** The library: shelves of films, files, links and posts, and where somebody stopped in a film. */
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, type Row } from "../core/rows.ts";
import { filmOf } from "./film.ts";
import { keep, readKept } from "./drafts.ts";
import { wholeList } from "./people.ts";
import { safeLink } from "./text.ts";

export type ItemKind = "film" | "film_link" | "sound" | "file" | "link" | "post";
export interface Shelf { id: string; title: string; about: string | null; items: Row[] }
export const isFilm = (i: Row): boolean => i["kind"] === "film" || i["kind"] === "film_link" || i["kind"] === "sound";
/** Something to open: a link that is none, or a film nobody can play, is not put on a shelf. */
export const opens = (i: Row): boolean => {
  switch (i["kind"]) {
    case "film_link": return filmOf(str(i["film_link"])) !== null || safeLink(str(i["film_link"]) ?? "") !== null;
    case "link": return safeLink(str(i["link"]) ?? "") !== null;
    case "post": return idOf(i["post_id"]) !== null;
    default: return true;
  }
};
export async function readLibrary(port: MemberPort): Promise<{ shelves: Shelf[]; items: Row[] }> {
  const [collections, all] = await Promise.all([port.all("collections"), wholeList(port, "library_items", 99)]);
  const items = all.filter(opens);
  const byPlace = (a: Row, b: Row) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0);
  const shelves = [...collections].sort(byPlace).map((c): Shelf => ({ id: String(c["id"]), title: str(c["title"]) ?? "", about: str(c["about"]), items: items.filter((i) => idOf(i["collection_id"]) === String(c["id"])).sort(byPlace) })).filter((s) => s.items.length > 0);
  return { shelves, items };
}
export const itemsSaying = (items: readonly Row[], words: string): Row[] => items.filter((i) => words.toLocaleLowerCase().split(/\s+/).every((w) => `${str(i["title"]) ?? ""} ${str(i["about"]) ?? ""}`.toLocaleLowerCase().includes(w)));

// ── where somebody stopped ── On this device, under their own number: the community is not told what they watch.
export interface Place { itemId: string; at: number; of: number | null; when: number }
const key = (me: string) => `community.places.${me}`;
export function readPlaces(me: string): Place[] {
  try {
    const held = JSON.parse(readKept(key(me)) ?? "[]") as Place[];
    return Array.isArray(held) ? held.filter((p) => typeof p.itemId === "string" && typeof p.at === "number") : [];
  } catch {
    return [];
  }
}
export function keepPlace(me: string, place: Place): void {
  const others = readPlaces(me).filter((p) => p.itemId !== place.itemId);
  // The first seconds and the last are no place to go on from.
  const over = place.at < 15 || (place.of !== null && place.at > place.of - 20);
  keep(key(me), JSON.stringify((over ? others : [place, ...others]).slice(0, 20)));
}
/** "31:10", "1:02:05" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${String(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${String(Math.floor(s / 60))}:${two(s % 60)}`;
}
