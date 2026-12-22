/**
 * The answers under a post. Reading other people's waits for Adminium (`manifest/waits.ts`); with it comes a door of its own
 * beside `my_answers`, and `where` in what a page may ask, so only this post's are read. One's own are there today.
 */
import type { Door, MemberPort, Page } from "../core/port.ts";
import { idOf, type Row } from "../core/rows.ts";

/** The door that comes in with the feature. */
export const ANSWERS_DOOR = "comments" as Door;
type Asked = { offset?: number; limit?: number; where?: Record<string, string> };
const pageOf = (port: MemberPort, asked: Asked): Promise<Page> => (port.page as (door: Door, at: Asked) => Promise<Page>)(ANSWERS_DOOR, asked);
const LIMIT = 49;

export interface Answers {
  /** Oldest first. */
  rows: Row[];
  read: number;
  more: boolean;
}
export const NO_ANSWERS: Answers = { rows: [], read: 0, more: true };
const when = (r: Row) => Date.parse(String(r["created_at"]));

/** The newest ones first, and further back each time it is asked. */
export async function readAnswers(port: MemberPort, postId: string, from: Answers = NO_ANSWERS, n = 20, most = 4): Promise<Answers> {
  const rows = new Map(from.rows.map((r) => [String(r["id"]), r]));
  const had = rows.size;
  let { read, more } = from;
  for (let k = 0; k < most && more && rows.size < had + n; k += 1) {
    const page = await pageOf(port, { offset: read, limit: LIMIT, where: { post_id: postId } });
    for (const r of page.rows) if (idOf(r["post_id"]) === postId) rows.set(String(r["id"]), r);
    read += page.rows.length;
    more = page.more;
  }
  return { rows: [...rows.values()].sort((a, b) => when(a) - when(b)), read, more };
}
/** Newest answers of all, for "new for you". */
export const newestAnswers = async (port: MemberPort): Promise<Row[]> => (await pageOf(port, { limit: LIMIT })).rows;

export interface Thread { top: Row; under: Row[] }
/** One step deep: an answer to an answer to an answer stands under the first. One whose parent is not there stands by itself. */
export function threadsOf(rows: readonly Row[]): Thread[] {
  const byId = new Map(rows.map((r) => [String(r["id"]), r]));
  const topOf = (row: Row): Row => {
    let at = row;
    for (let n = 0; n < 50; n += 1) {
      const above = byId.get(idOf(at["answers_id"]) ?? "");
      if (above === undefined || above === at) return at;
      at = above;
    }
    return at;
  };
  const threads = new Map<string, Thread>();
  for (const r of rows) {
    const top = topOf(r);
    const id = String(top["id"]);
    if (!threads.has(id)) threads.set(id, { top, under: [] });
    if (top !== r) threads.get(id)!.under.push(r);
  }
  return [...threads.values()].sort((a, b) => when(a.top) - when(b.top));
}
