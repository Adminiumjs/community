/** Leaving for good, with what the person wants to become of their posts. */
import { leaveForGood, type MayLeave } from "../core/leave.ts";
import type { MemberPort } from "../core/port.ts";

/** `take`: their words and pictures go. `leave`: the words stay, under "Former member". Null: nobody was asked, and they go. */
export type Posts = "take" | "leave" | null;
export async function leave(port: MemberPort, posts: Posts): Promise<MayLeave> {
  // Adminium can only take them so far. Whoever wants to leave them there must not lose them: nothing is deleted.
  if (posts === "leave") throw new Error("Leaving the posts there is not possible yet");
  return leaveForGood(port);
}
