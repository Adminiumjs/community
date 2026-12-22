/** One's own likes and follows: a row each, switched on and off. A second press while the first is on its way changes nothing. */
import { Refused, type Door, type MemberPort } from "../core/port.ts";
import { idOf, yes, type Row } from "../core/rows.ts";

export interface Mark { id: string; on: boolean }
export type Marks = ReadonlyMap<string, Mark>;
export const likeKey = (target: "post" | "comment", id: string): string => `${target}:${id}`;

const keyOf = (door: "likes" | "follows", r: Row): string => (door === "follows" ? likeKey("post", idOf(r["post_id"]) ?? "") : r["target"] === "comment" ? likeKey("comment", idOf(r["comment_id"]) ?? "") : likeKey("post", idOf(r["post_id"]) ?? ""));
async function read(port: MemberPort, door: "likes" | "follows"): Promise<Map<string, Mark>> {
  // Newest first, and only so far: a like from long ago is not looked for on every page.
  const rows: Row[] = [];
  for (let n = 0; n < 4; n += 1) {
    const got = await port.page(door, { offset: rows.length, limit: 49 });
    rows.push(...got.rows);
    if (!got.more) break;
  }
  return new Map(rows.map((r) => [keyOf(door, r), { id: String(r["id"]), on: yes(r["on"]) || r["on"] === undefined }]));
}
export const readLikes = (port: MemberPort): Promise<Map<string, Mark>> => read(port, "likes");
export const readFollows = (port: MemberPort): Promise<Map<string, Mark>> => read(port, "follows");

async function set(port: MemberPort, door: "likes" | "follows", change: Door, marks: Marks, key: string, values: Row, on: boolean): Promise<Mark> {
  const held = marks.get(key);
  if (held !== undefined) {
    if (held.on !== on) await port.change(change, held.id, { on });
    return { id: held.id, on };
  }
  if (!on) return { id: "", on: false };
  try {
    return { id: String((await port.make(door, values))["id"]), on: true };
  } catch (error) {
    // Liked in another tab, or longer ago than was read: there is one already, so it is that one.
    if (!(error instanceof Refused) || error.status === 403 || error.status === 429 || error.status === 401) throw error;
    const known = (await read(port, door)).get(key);
    if (known === undefined) throw error;
    if (!known.on) await port.change(change, known.id, { on: true });
    return { id: known.id, on: true };
  }
}
export const setLike = (port: MemberPort, marks: Marks, target: "post" | "comment", id: string, spaceId: string, on: boolean): Promise<Mark> =>
  set(port, "likes", "change_like", marks, likeKey(target, id), { space_id: spaceId, target, [target === "post" ? "post_id" : "comment_id"]: id }, on);
export const setFollow = (port: MemberPort, marks: Marks, postId: string, spaceId: string, on: boolean): Promise<Mark> =>
  set(port, "follows", "change_follow", marks, likeKey("post", postId), { space_id: spaceId, post_id: postId }, on);
