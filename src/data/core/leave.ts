/**
 * Deleting an account. Adminium takes the account away at once, and refuses it while the person still pays. This looks first
 * all the same, at the membership itself, and never sends the wish while there is one: nothing is taken back for a wish that is refused. "Runs" is said by Adminium's own record of the
 * membership, not by the community's copy of it.
 */
import type { MemberPort } from "./port.ts";
import { Refused } from "./port.ts";
import { filesOf, num, str, yes, type Row } from "./rows.ts";

export type MayLeave = { may: true } | { may: false; why: "runs" | "ends-later" | "starts-later" | "starting"; until: string | null };

const OVER = new Set(["ended", "pending"]);
export async function mayLeave(port: MemberPort): Promise<MayLeave> {
  // A read that fails throws, and nothing is deleted: not knowing is a no.
  const { memberships } = await port.memberships.mine();
  const running = memberships.find((m) => !OVER.has(m.status));
  if (running === undefined) return { may: true };
  const until = running.endsAt ?? running.paidThrough ?? null;
  return { may: false, why: running.status === "scheduled" ? "starts-later" : running.status === "cancelling" ? "ends-later" : "runs", until };
}

const EMPTY_POST: Row = { state: "taken_back", title: null, body: null, pictures: null, picture_words: null, files: null, film_link: null };
/** Takes back a post with everything that hangs on it; Adminium keeps none of its files. */
export const takeBackPost = (port: MemberPort, id: string): Promise<Row> => port.change("take_back_post", id, EMPTY_POST);
export const takeBackAnswer = (port: MemberPort, id: string): Promise<Row> => port.change("take_back_answer", id, { state: "taken_back", body: null, picture: null, picture_words: null });

/**
 * Leaves for good. Adminium empties the names and the words; pictures it does not know as words, so everything with a picture
 * or a file is taken back first. One that waits for a decision, or that the team hid, stays with the team until it is decided.
 */
export async function leaveForGood(port: MemberPort): Promise<MayLeave> {
  const may = await mayLeave(port);
  if (!may.may) return may;
  const free = (r: Row) => str(r["state"]) === "shown" && !yes(r["by_team"]) && (num(r["reported"]) ?? 0) === 0;
  for (const p of (await port.all("my_posts")).filter((r) => free(r) && filesOf(r["pictures"]).length + filesOf(r["files"]).length > 0)) await takeBackPost(port, String(p["id"]));
  for (const c of (await port.all("my_answers")).filter((r) => free(r) && str(r["picture"]) !== null)) await takeBackAnswer(port, String(c["id"]));
  // Asked again right before: somebody may have bought a level in another tab meanwhile.
  const still = await mayLeave(port);
  if (!still.may) return still;
  try {
    await port.forget();
  } catch (error) {
    // Adminium knows more than the list says: a payment page left open in another tab may still be paid.
    if (!(error instanceof Refused) || error.code !== "PUBLIC_MEMBERSHIP_RUNNING") throw error;
    const { reason, until } = error.details;
    return { may: false, why: reason === "starting" || reason === "ends-later" ? reason : "runs", until: str(until) };
  }
  return { may: true };
}
