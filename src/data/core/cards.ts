/**
 * Who wrote it. A post carries a person's number and no name; the name stands on their card, which Adminium shows as long as
 * they are in. Somebody who left, was banned or deleted their account has no card any more: "Former member".
 *
 * A community can have thousands of cards, so a page asks for those of the people on it: the newest hundred in one request,
 * which is everybody in most communities, then one by one whoever is missing.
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
  /** Their card is being asked for: neither here nor gone. */
  asked?: true;
}
export interface Cards {
  /** Who wrote this row (`person_id` and `card_id`, or `by_team` and `team_id`). */
  of(row: Row): Person;
  byCard(id: string): Person | null;
}
export interface Named { cardId: string; personId: string; name: string }
const GONE: Person = { cardId: null, name: null, team: false, picture: null, helped: 0 };
const ASKED: Person = { ...GONE, asked: true };
const AT_ONCE = 6;
/** So many pages of cards for whoever types a name: past that, Adminium has to search (`memberLists` in `waits.ts`). */
const PAGES = 10;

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

export class CardBook implements Cards {
  private readonly port: MemberPort;
  private readonly told: () => void;
  private readonly byPerson = new Map<string, Person>();
  private readonly byId = new Map<string, Person>();
  private readonly people = new Map<string, string>();
  private crew = new Map<string, Person>();
  /** Asked for already, whatever came back. */
  private readonly sought = new Set<string>();
  private readonly queue = new Set<string>();
  private readonly missing = new Set<string>();
  private flying = 0;
  /** Cards that came one by one, and stand further on in the list. */
  private readonly alone = new Set<string>();
  private pages = 0;
  private whole = false;
  private further: Promise<void> | null = null;
  /** `told`: somebody's card came in. */
  constructor(port: MemberPort, told: () => void = () => undefined) {
    this.port = port;
    this.told = told;
  }
  /** The team, and the first cards. */
  async open(): Promise<this> {
    const [crew] = await Promise.all([team(this.port), this.next()]);
    this.crew = new Map(crew.map((m): [string, Person] => {
      const url = this.port.picture("team", m, "picture");
      return [String(m["id"]), { cardId: null, name: str(m["name"]), team: true, picture: url === null ? null : { url }, helped: 0 }];
    }));
    return this;
  }
  private put(c: Row): void {
    const id = String(c["id"]);
    const person: Person = { cardId: id, name: str(c["name"]), team: false, picture: str(c["picture"]) === null ? null : { cardId: id }, helped: num(c["helped"]) ?? 0 };
    this.byId.set(id, person);
    this.byPerson.set(String(c["person_id"]), person);
    this.people.set(id, String(c["person_id"]));
  }
  private async next(): Promise<void> {
    const got = await this.port.page("cards", { offset: this.byId.size - this.alone.size, limit: 99 });
    got.rows.forEach((c) => {
      this.alone.delete(String(c["id"]));
      this.put(c);
    });
    this.pages += 1;
    this.whole = !got.more;
  }
  /** Everybody, for whoever types a name: on through the list, once. */
  everybody(): Promise<void> {
    return (this.further ??= (async () => {
      while (!this.whole && this.pages < PAGES) {
        await this.next();
        this.told();
      }
    })().catch(() => {
      this.further = null;
    }));
  }
  private seek(cardId: string): void {
    if (this.sought.has(cardId)) return;
    this.sought.add(cardId);
    this.queue.add(cardId);
    queueMicrotask(() => this.fly());
  }
  private fly(): void {
    for (const id of this.queue) {
      if (this.flying >= AT_ONCE) return;
      this.queue.delete(id);
      this.flying += 1;
      void this.fetch(id).finally(() => {
        this.flying -= 1;
        this.told();
        this.fly();
      });
    }
  }
  /** Not there for this reader, or not to be had just now: named as somebody who is gone, until the page is looked at again. */
  private async fetch(id: string): Promise<void> {
    const row = await this.port.one("cards", id).catch(() => null);
    if (row !== null && !this.byId.has(id)) {
      this.alone.add(id);
      this.put(row);
    }
    this.missing.add(id);
  }
  private card(id: string | null): Person {
    if (id === null) return GONE;
    const known = this.byId.get(id);
    if (known !== undefined) return known;
    if (this.whole || this.missing.has(id)) return GONE;
    this.seek(id);
    return ASKED;
  }
  of(row: Row): Person {
    if (yes(row["by_team"])) return this.crew.get(idOf(row["team_id"]) ?? "") ?? { ...GONE, team: true };
    return this.byPerson.get(idOf(row["person_id"]) ?? "") ?? this.card(idOf(row["card_id"]));
  }
  byCard(id: string): Person | null {
    const person = this.card(id);
    return person === GONE ? null : person;
  }
  /** The ones that have come in, by name. */
  get named(): Named[] {
    return [...this.byId].flatMap(([cardId, p]) => (p.name === null ? [] : [{ cardId, personId: this.people.get(cardId)!, name: p.name }])).sort((a, b) => a.name.localeCompare(b.name));
  }
  /** Waits for the cards of these, for a page that is drawn once. */
  async have(cardIds: readonly (string | null)[]): Promise<this> {
    const missing = this.whole ? [] : [...new Set(cardIds)].filter((id): id is string => id !== null && !this.byId.has(id) && !this.missing.has(id));
    for (let i = 0; i < missing.length; i += AT_ONCE) await Promise.all(missing.slice(i, i + AT_ONCE).map((id) => this.fetch(id)));
    return this;
  }
}
/** The cards of these people alone: for a page that names a few. */
export const readCards = async (port: MemberPort, cardIds: readonly (string | null)[]): Promise<Cards> => (await new CardBook(port).open()).have(cardIds);
