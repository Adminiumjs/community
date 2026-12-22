/** What is there for somebody by name: who named them, and, once answers can be read, who answered them. */
import type { MemberPort } from "../core/port.ts";
import { idOf, str, yes, type Row } from "../core/rows.ts";
import { newestAnswers } from "./answers.ts";
import { spaceOf } from "./feed.ts";
import { byHidden, type Hidden } from "./hidden.ts";

export interface ForMe {
  id: string;
  kind: "mention" | "question" | "answer";
  at: string;
  spaceId: string;
  /** Where a press goes; null: what it was about is gone. */
  postId: string | null;
  /** What was written, and by whom. */
  row: Row | null;
  /** The post it stands under, where that is known. */
  post: Row | null;
}
/** So many posts are looked up one by one when the newest page does not hold them. */
const LOOKED_UP = 4;

/** Newest first. `known`: posts the page has read already. `answers`: whether other people's can be read. */
export async function readForMe(port: MemberPort, { known, hidden, answers, me }: { known: readonly Row[]; hidden: Hidden; answers: boolean; me: string }): Promise<{ list: ForMe[]; more: boolean }> {
  const [mentions, replies, posts, mine] = await Promise.all([
    port.page("mentions", { limit: 49 }),
    answers ? newestAnswers(port) : Promise.resolve<Row[]>([]),
    answers ? port.page("my_posts", { limit: 49 }).then((p) => p.rows) : Promise.resolve<Row[]>([]),
    answers ? port.page("my_answers", { limit: 49 }).then((p) => p.rows) : Promise.resolve<Row[]>([]),
  ]);
  const post = new Map([...known, ...posts].map((r) => [String(r["id"]), r]));
  const answer = new Map(replies.map((r) => [String(r["id"]), r]));
  const myPosts = new Map(posts.map((r) => [String(r["id"]), r]));
  const myAnswers = new Set(mine.map((r) => String(r["id"])));
  const list: ForMe[] = [];
  for (const r of replies) {
    if (idOf(r["person_id"]) === me && !yes(r["by_team"])) continue;
    const postId = idOf(r["post_id"]) ?? "";
    const toPost = myPosts.get(postId);
    const toAnswer = myAnswers.has(idOf(r["answers_id"]) ?? "");
    if (toPost === undefined && !toAnswer) continue;
    list.push({ id: `a${String(r["id"])}`, kind: toPost?.["kind"] === "question" && !toAnswer ? "question" : "answer", at: String(r["created_at"]), spaceId: spaceOf(r), postId, row: r, post: post.get(postId) ?? null });
  }
  const told = new Set(list.map((x) => x.id));
  let looked = 0;
  for (const m of mentions.rows) {
    const inAnswer = idOf(m["comment_id"]);
    const base = { id: `m${String(m["id"])}`, kind: "mention" as const, at: String(m["created_at"]), spaceId: spaceOf(m) };
    if (inAnswer !== null) {
      // An answer nobody can read yet: nothing to show, and nowhere to go.
      if (!answers || told.has(`a${inAnswer}`)) continue;
      const row = answer.get(inAnswer) ?? null;
      list.push({ ...base, postId: row === null ? null : idOf(row["post_id"]), row, post: row === null ? null : (post.get(idOf(row["post_id"]) ?? "") ?? null) });
      continue;
    }
    const id = idOf(m["post_id"]) ?? "";
    if (!post.has(id) && looked < LOOKED_UP) {
      looked += 1;
      const row = await port.one("one_post", id);
      if (row !== null) post.set(id, row);
    }
    const row = post.get(id) ?? null;
    // Past the ones looked up, whether it is still there is not known: the press finds out.
    list.push({ ...base, postId: row === null && looked >= LOOKED_UP ? id : row === null ? null : id, row, post: row });
  }
  const seen = list.filter((x) => x.row === null || !byHidden(hidden, x.row));
  return { list: seen.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), more: mentions.more };
}
export const newOnes = (list: readonly ForMe[], since: string | null): ForMe[] => (since === null ? [...list] : list.filter((x) => Date.parse(x.at) > Date.parse(since)));

export type Folded = { kind: "one"; item: ForMe } | { kind: "many"; postId: string; items: ForMe[] };
/** More than four answers to one post stand as one line. */
export function folded(list: readonly ForMe[], from = 5): Folded[] {
  const count = new Map<string, ForMe[]>();
  for (const x of list) if (x.kind === "question" && x.postId !== null) count.set(x.postId, [...(count.get(x.postId) ?? []), x]);
  const out: Folded[] = [];
  const done = new Set<string>();
  for (const item of list) {
    const all = item.kind === "question" && item.postId !== null ? count.get(item.postId)! : [];
    if (all.length < from) out.push({ kind: "one", item });
    else if (!done.has(item.postId!)) {
      done.add(item.postId!);
      out.push({ kind: "many", postId: item.postId!, items: all });
    }
  }
  return out;
}
export const firstWords = (row: Row | null, most = 160): string => {
  const text = (str(row?.["body"]) ?? str(row?.["title"]) ?? "").replace(/\s+/g, " ").trim();
  return text.length <= most ? text : `${text.slice(0, most).replace(/\s+\S*$/, "")}…`;
};
