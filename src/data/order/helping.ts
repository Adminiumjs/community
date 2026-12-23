/** Keeping order in one's spaces, as a member the team named: what is reported there, and one step, "hide with a reason". */
import type { Me, Space } from "../core/community.ts";
import { Refused, type MemberPort } from "../core/port.ts";
import { readCards, type Person } from "../core/cards.ts";
import { filesOf, idOf, str, type Row } from "../core/rows.ts";
import { spaceOf } from "../talk/feed.ts";
import { readHelpers } from "../talk/people.ts";
import type { About } from "./reporting.ts";

export const WHY_MOST = 300;
/** Quick reasons, in a helper's words; `private` is somebody's own data or work shown without asking. */
export const QUICK = ["insult", "advert", "off_topic", "private"] as const;
export type Quick = (typeof QUICK)[number];

export interface Flagged extends About { target: "post" | "comment"; postId: string; space: string; at: string; title: string | null; body: string; by: Person; row: Row; pictures: { id: string }[] }

/** The spaces this person keeps order in. */
export async function readMySpaces(port: MemberPort, me: Me, spaces: readonly Space[]): Promise<Space[]> {
  if (me.card === null || me.standing !== "active") return [];
  const helpers = await readHelpers(port);
  return spaces.filter((s) => s.lacks === null && helpers.get(s.id)?.includes(me.card!.id) === true);
}
/** The oldest first: whoever waits longest. What somebody reported of the helper's own is not said to them. */
export async function readFlagged(port: MemberPort, me: Me, mine: readonly Space[]): Promise<Flagged[]> {
  if (mine.length === 0) return [];
  const [posts, answers] = await Promise.all([port.all("reported_posts"), port.all("reported_answers")]);
  const cards = await readCards(port, [...posts, ...answers].map((r) => idOf(r["card_id"])));
  const of = (target: "post" | "comment") => (row: Row): Flagged[] => {
    const space = mine.find((s) => s.id === spaceOf(row));
    if (space === undefined || idOf(row["person_id"]) === me.id) return [];
    const id = String(row["id"]);
    return [{ target, id, postId: target === "post" ? id : (idOf(row["post_id"]) ?? id), spaceId: space.id, space: space.name, at: String(row["created_at"]), title: str(row["title"]), body: str(row["body"]) ?? "", by: cards.of(row), row, pictures: filesOf(row[target === "post" ? "pictures" : "picture"]) }];
  };
  return [...posts.flatMap(of("post")), ...answers.flatMap(of("comment"))].sort((a, b) => a.at.localeCompare(b.at));
}
export type Hidden = "done" | "already" | "not-yours";
/** `already`: the team or another helper was quicker, or whoever wrote it took it back. */
export async function hide(port: MemberPort, what: Flagged, why: string): Promise<Hidden> {
  try {
    await port.make("hide", { space_id: what.spaceId, target: what.target, [what.target === "post" ? "post_id" : "comment_id"]: what.id, reason: why.trim().slice(0, WHY_MOST) });
    return "done";
  } catch (error) {
    // Too many in a while, or nobody is signed in any more: not about this one.
    if (!(error instanceof Refused) || error.status === 429 || error.status === 401 || error.status >= 500) throw error;
    const door = what.target === "post" ? "reported_posts" : "reported_answers";
    const there = (await port.all(door)).some((r) => String(r["id"]) === what.id);
    return there ? "not-yours" : "already";
  }
}
