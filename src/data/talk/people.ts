/** The names beside what people wrote, and the names as they may be written into a post. */
import { CardBook, type Cards, type Named } from "../core/cards.ts";
import type { MemberPort } from "../core/port.ts";
import { idOf } from "../core/rows.ts";

export { team } from "../core/cards.ts";
export type { Named };
export interface People extends Cards {
  /** Everybody with a name on their card who has come in so far, by name. */
  named: Named[];
  /** Looks for more of them, by the name somebody types. */
  find: (words: string) => Promise<void>;
}
/** As it stands now: a new one each time somebody's card comes in, so that a page draws it. */
const seen = (book: CardBook): People => ({ of: (row) => book.of(row), byCard: (id) => book.byCard(id), named: book.named, find: (words) => book.find(words) });
/** `told` answers false once its page is gone. */
export async function readPeople(port: MemberPort, told?: (people: People) => boolean | void): Promise<People> {
  const book = CardBook.of(port);
  if (told !== undefined) book.hears(() => told(seen(book)));
  return seen(await book.open());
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
