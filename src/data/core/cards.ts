/**
 * Who wrote it. A post carries a person's number and no name; the name stands on their card, which Adminium shows as long as
 * they are in. Somebody who left, was banned or deleted their account has no card any more: "Former member".
 */
import type { MemberPort } from "./port.ts";
import { idOf, num, str, yes, type Row } from "./rows.ts";

export interface Person {
  /** The card's key: where a press on the name goes. Null: a team member, or somebody who is gone. */
  cardId: string | null;
  name: string | null;
  team: boolean;
  /** Their picture: an address, or a card whose file the page fetches. */
  picture: { url: string } | { cardId: string } | null;
  helped: number;
}
export interface Cards {
  /** Who wrote this row (`person_id`, or `by_team` and `team_id`). */
  of(row: Row): Person;
  byCard(id: string): Person | null;
}
const GONE: Person = { cardId: null, name: null, team: false, picture: null, helped: 0 };

export async function readCards(port: MemberPort): Promise<Cards> {
  const [cards, team] = await Promise.all([port.all("cards"), port.all("team")]);
  const people = new Map<string, Person>();
  const byId = new Map<string, Person>();
  for (const c of cards) {
    const id = String(c["id"]);
    const person: Person = { cardId: id, name: str(c["name"]), team: false, picture: str(c["picture"]) === null ? null : { cardId: id }, helped: num(c["helped"]) ?? 0 };
    byId.set(id, person);
    people.set(String(c["person_id"]), person);
  }
  const crew = new Map(team.map((m): [string, Person] => {
    const url = port.picture("team", m, "picture");
    return [String(m["id"]), { cardId: null, name: str(m["name"]), team: true, picture: url === null ? null : { url }, helped: 0 }];
  }));
  return {
    of: (row) => (yes(row["by_team"]) ? (crew.get(idOf(row["team_id"]) ?? "") ?? { ...GONE, team: true }) : (people.get(idOf(row["person_id"]) ?? "") ?? GONE)),
    byCard: (id) => byId.get(id) ?? null,
  };
}
