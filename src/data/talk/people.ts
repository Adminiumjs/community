/**
 * Everybody's cards, for the names beside what they wrote. `readCards` stops at a few hundred; here every card is read, so
 * nobody who is still in is called "Former member". And the names as they may be written into a post.
 */
import { readCards, type Cards } from "../core/cards.ts";
import type { Door, MemberPort } from "../core/port.ts";
import { str, type Row } from "../core/rows.ts";

/** A list to its end, or to its twentieth page. `limit` is one less than the door gives at most: the page asks for one more. */
export async function wholeList(port: MemberPort, door: Door, limit: number, most = 20): Promise<Row[]> {
  const out: Row[] = [];
  for (let n = 0; n < most; n += 1) {
    const got = await port.page(door, { offset: out.length, limit });
    out.push(...got.rows);
    if (!got.more) break;
  }
  return out;
}

export interface Named { cardId: string; personId: string; name: string }
export interface People extends Cards {
  /** Everybody with a name on their card, by name. */
  named: Named[];
}
export async function readPeople(port: MemberPort): Promise<People> {
  const rows = await wholeList(port, "cards", 99);
  const cards = await readCards({ ...port, all: async (door) => (door === "cards" ? rows : team(port)) });
  const named = rows.flatMap((c) => {
    const name = str(c["name"]);
    return name === null ? [] : [{ cardId: String(c["id"]), personId: String(c["person_id"]), name }];
  });
  return { ...cards, named: named.sort((a, b) => a.name.localeCompare(b.name)) };
}

/** What rarely changes and nobody is kept from: read once while the page is open. */
const teams = new WeakMap<MemberPort, Promise<Row[]>>();
export function team(port: MemberPort): Promise<Row[]> {
  let read = teams.get(port);
  if (read === undefined) {
    read = port.all("team");
    teams.set(port, read);
    read.catch(() => teams.delete(port));
  }
  return read;
}
