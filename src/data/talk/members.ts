/** The people who chose to be found, and what somebody wrote. */
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";

export interface Tile { cardId: string; picture: boolean; personId: string; name: string; place: string | null; about: string | null; askMe: string | null; helped: number; since: string | null }
/** Fewer than this: said so, and nothing to filter. */
export const FEW = 5;
/** So many pages for whoever looks for a name: past that, Adminium has to search (`memberLists` in `waits.ts`). */
export const MOST_PAGES = 10;
const tileOf = (r: Row): Tile[] => {
  const name = str(r["name"]);
  return name === null ? [] : [{ cardId: String(r["id"]), picture: str(r["picture"]) !== null, personId: String(r["person_id"]), name, place: str(r["place"]), about: str(r["about"]), askMe: str(r["ask_me"]), helped: num(r["helped"]) ?? 0, since: str(r["created_at"]) }];
};
export interface Listed { tiles: Tile[]; /** Rows read so far, with a name or without. */ read: number; more: boolean }
export const NOBODY_YET: Listed = { tiles: [], read: 0, more: true };
/** The next page of the list, whoever came last first. */
export async function nextMembers(port: MemberPort, so: Listed): Promise<Listed> {
  const { rows, more } = await port.page("member_list", { offset: so.read, limit: 99 });
  // Somebody new moves everybody on by one: nobody stands there twice.
  const there = new Set(so.tiles.map((m) => m.cardId));
  return { tiles: [...so.tiles, ...rows.flatMap(tileOf).filter((m) => !there.has(m.cardId))], read: so.read + rows.length, more };
}
/** Those of the list who keep order in a space. */
export const readKeepers = async (port: MemberPort, cardIds: readonly string[]): Promise<Tile[]> => (await Promise.all(cardIds.map((id) => port.one("member_list", id).catch(() => null)))).flatMap((r) => (r === null ? [] : tileOf(r)));
export const called = (name: string, typed: string): boolean => name.toLocaleLowerCase().split(/\s+/).some((w) => w.startsWith(typed.trim().toLocaleLowerCase())) || name.toLocaleLowerCase().startsWith(typed.trim().toLocaleLowerCase());

export interface MyCard { id: string; name: string; place: string; about: string; askMe: string; link: string; listed: boolean; picture: string | null; state: string }
export async function readMyCard(port: MemberPort): Promise<MyCard | null> {
  const [r] = (await port.page("my_card", { limit: 1 })).rows;
  if (r === undefined) return null;
  const text = (k: string) => str(r[k]) ?? "";
  return { id: String(r["id"]), name: text("name"), place: text("place"), about: text("about"), askMe: text("ask_me"), link: text("link"), listed: yes(r["listed"]), picture: str(r["picture"]), state: str(r["state"]) ?? "shown" };
}
/** Asked once: the answer is on the card, and that it was asked on this device. */
export const askedKey = (me: string): string => `community.list-asked.${me}`;
export const ofPerson = (row: Row, personId: string): boolean => !yes(row["by_team"]) && idOf(row["person_id"]) === personId;
/** The rule the name keeps on Adminium: at most four digits, no address. */
export const nameProblem = (name: string): "empty" | "digits" | null => (name.trim() === "" ? "empty" : (name.match(/\d/g)?.length ?? 0) > 4 ? "digits" : null);
