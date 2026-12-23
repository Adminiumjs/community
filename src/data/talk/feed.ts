/**
 * The posts, newest first. Adminium gives them in pages, of every space this person is in, and sorts nothing out: a space's
 * page leafs on until it has enough of its own, and stops after a few reads whether it has or not.
 */
import type { MemberPort } from "../core/port.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";

/** One less than the door gives at most: the port asks for one more to know whether there is any. */
export const PAGE = 49;
/** A post taken back moves the rest up by one; so many are asked for again, so none is jumped over. */
const OVERLAP = 3;

export interface Feed {
  /** Everything read so far, newest first. */
  rows: Row[];
  read: number;
  more: boolean;
}
export const EMPTY_FEED: Feed = { rows: [], read: 0, more: true };

/** Reads on until `n` more are wanted ones, at most `most` pages. */
export async function readOn(port: MemberPort, from: Feed, wanted: (row: Row) => boolean, n: number, most = 4): Promise<Feed> {
  const rows = [...from.rows];
  const known = new Set(rows.map((r) => String(r["id"])));
  let { read, more } = from;
  let got = 0;
  for (let k = 0; k < most && more && got < n; k += 1) {
    const offset = Math.max(0, read - OVERLAP);
    const page = await port.page("feed", { offset, limit: PAGE });
    for (const row of page.rows) {
      if (known.has(String(row["id"]))) continue;
      known.add(String(row["id"]));
      rows.push(row);
      if (wanted(row)) got += 1;
    }
    read = offset + page.rows.length;
    more = page.more;
  }
  return { rows, read, more };
}

export interface Look {
  /** What is on the page, as it is now: changed ones changed, and those gone that are not there any more. */
  feed: Feed;
  /** New since: shown only when the reader asks for them. */
  fresh: Row[];
}
/** The newest page again: what came, what changed, and what is gone. */
export async function lookAgain(port: MemberPort, feed: Feed, limit = PAGE): Promise<Look> {
  const page = await port.page("feed", { limit });
  const now = new Map(page.rows.map((r) => [String(r["id"]), r]));
  const known = new Set(feed.rows.map((r) => String(r["id"])));
  const oldest = str(page.rows.at(-1)?.["created_at"]);
  // Older than the page reaches: not asked about.
  const covered = (r: Row) => !page.more || (oldest !== null && Date.parse(String(r["created_at"])) > Date.parse(oldest));
  const newest = Date.parse(String(feed.rows[0]?.["created_at"] ?? 0));
  return {
    feed: { ...feed, rows: feed.rows.flatMap((r) => { const same = now.get(String(r["id"])); return same !== undefined ? [same] : covered(r) ? [] : [r]; }) },
    fresh: page.rows.filter((r) => !known.has(String(r["id"])) && Date.parse(String(r["created_at"])) >= newest),
  };
}

/** Its writer left and took everything along. With answers it stays for their sake; without any there is nothing to show. */
export const isEmptied = (row: Row): boolean => !yes(row["by_team"]) && str(row["title"]) === null && str(row["body"]) === null && str(row["film_link"]) === null && filesOf(row["pictures"]).length + filesOf(row["files"]).length === 0;
export const isLeftOver = (row: Row): boolean => isEmptied(row) && (num(row["comments"]) ?? 0) === 0;
export const spaceOf = (row: Row): string => idOf(row["space_id"]) ?? "";
export const isNew = (row: Row, since: string | null): boolean => since !== null && Date.parse(String(row["created_at"])) > Date.parse(since);
export const isPinned = (row: Row): boolean => str(row["pinned_at"]) !== null;
/** A question nobody has answered yet. */
export const isWaiting = (row: Row): boolean => row["kind"] === "question" && yes(row["waiting"]);
/** Every word of the question, somewhere in the title or the text: among what is loaded. */
export function saysAll(row: Row, words: string): boolean {
  const text = `${str(row["title"]) ?? ""}\n${str(row["body"]) ?? ""}`.toLocaleLowerCase();
  return words.toLocaleLowerCase().split(/\s+/).every((w) => text.includes(w));
}

/** The pinned posts of every space that is theirs, however old. */
export const readPinned = async (port: MemberPort): Promise<Row[]> => (await port.all("pinned")).filter(isPinned);
/** The spaces somebody else wrote in since the last visit, among what was read. */
export const freshSpaces = (rows: readonly Row[], since: string | null, me: string): ReadonlySet<string> =>
  new Set(rows.filter((r) => isNew(r, since) && (yes(r["by_team"]) || idOf(r["person_id"]) !== me)).map(spaceOf));

/** Kept while the page is open, so going back shows what was read; the page asks again at once all the same. */
const memory = new WeakMap<MemberPort, Feed>();
export const keptFeed = (port: MemberPort): Feed | null => memory.get(port) ?? null;
export const keepFeed = (port: MemberPort, feed: Feed): void => void memory.set(port, feed);
export const dropFeed = (port: MemberPort): void => void memory.delete(port);
