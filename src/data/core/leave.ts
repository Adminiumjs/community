/**
 * Deleting an account. Adminium takes the account away at once, and refuses it while the person still pays. This looks first
 * all the same, at the membership itself, so that the page can say why, and until when. "Runs" is said by Adminium's own record of the
 * membership, not by the community's copy of it.
 */
import { Refused, type MemberPort, type Posts } from "./port.ts";
import { str, type Row } from "./rows.ts";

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
 * Leaves for good. Adminium empties their name and address, and does with what they wrote what they say (`forget.choices` in
 * `public.ts`): their pictures and files go either way. What somebody reported before stays as it was quoted, with the team.
 */
export async function leaveForGood(port: MemberPort, posts: Posts): Promise<MayLeave> {
  const may = await mayLeave(port);
  if (!may.may) return may;
  try {
    await port.forget(posts);
  } catch (error) {
    // Adminium knows more than the list says: a payment page left open in another tab may still be paid.
    if (!(error instanceof Refused) || error.code !== "PUBLIC_MEMBERSHIP_RUNNING") throw error;
    const { reason, until } = error.details;
    return { may: false, why: reason === "starting" || reason === "ends-later" ? reason : "runs", until: str(until) };
  }
  return { may: true };
}
