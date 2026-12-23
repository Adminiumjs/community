/** What went wrong with a wish, in the few kinds a page has words for. */
import { Refused } from "../core/port.ts";

export type Trouble =
  /** Nothing went out, or nothing came back. */
  | { kind: "offline" }
  /** Too many in a while; `until` in milliseconds. */
  | { kind: "limit"; until: number }
  /** Signed out meanwhile. */
  | { kind: "signin" }
  /** Not allowed (any more): the space closed, the level ended, a pause. */
  | { kind: "shut" }
  /** It is not there any more. */
  | { kind: "gone" }
  | { kind: "other" };

export function troubleOf(error: unknown, now: number): Trouble {
  if (!(error instanceof Refused)) return { kind: "offline" };
  if (error.status === 429) return { kind: "limit", until: now + (error.retryAfter ?? 60) * 1000 };
  // So many of these an hour, or a day: it says which.
  if (error.code === "PUBLIC_LIMIT_REACHED") return { kind: "limit", until: now + (error.retryAfter ?? (error.details["per"] === "day" ? 86_400 : 3600)) * 1000 };
  if (error.status === 401 || error.code === "PUBLIC_CLAIM_REQUIRED") return { kind: "signin" };
  if (error.status === 404) return { kind: "gone" };
  if (error.status === 403) return { kind: "shut" };
  return { kind: "other" };
}
/** Whether it may have arrived all the same: no answer is not a no. */
export const mayHaveArrived = (error: unknown): boolean => !(error instanceof Refused) || error.status >= 500;
