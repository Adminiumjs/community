/** Everybody's cards, for the names beside what they wrote, and the names as they may be written into a post. */
import { readCards, type Cards } from "../core/cards.ts";
import type { MemberPort } from "../core/port.ts";
import { idOf, str, type Row } from "../core/rows.ts";

export interface Named { cardId: string; personId: string; name: string }
export interface People extends Cards {
  /** Everybody with a name on their card, by name. */
  named: Named[];
}
export async function readPeople(port: MemberPort): Promise<People> {
  const rows = await port.all("cards");
  // The same rows for both, and the team once.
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

/** Who keeps order, by space: their cards. One without a card any more is gone or was banned, and is not named. */
export async function readHelpers(port: MemberPort): Promise<ReadonlyMap<string, readonly string[]>> {
  const out = new Map<string, string[]>();
  for (const r of await port.all("helpers")) {
    const [space, card] = [idOf(r["space_id"]), idOf(r["profile_id"])];
    if (space !== null && card !== null) out.set(space, [...(out.get(space) ?? []), card]);
  }
  return out;
}
