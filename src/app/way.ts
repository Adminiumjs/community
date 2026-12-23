/** Where somebody was going when they had to sign in: the link in the mail opens a new page, which knows nothing of the old one. */
import type { MemberView } from "../surface-nav.ts";

export interface Way { view: MemberView; rest: string | null }
const KEPT = "community-way";
/** As long as the link in the mail works. */
const LASTS = 20 * 60_000;

export function keepWay(way: Way | null, now = Date.now()): void {
  try {
    if (way === null) globalThis.localStorage?.removeItem(KEPT);
    else globalThis.localStorage?.setItem(KEPT, JSON.stringify({ ...way, at: now }));
  } catch {
    // no storage: the way lasts for this page
  }
}
export function keptWay(now = Date.now()): Way | null {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEPT) ?? "null") as (Way & { at: number }) | null;
    if (kept === null || typeof kept.view !== "string" || typeof kept.at !== "number" || now - kept.at > LASTS) return null;
    return { view: kept.view, rest: typeof kept.rest === "string" ? kept.rest : null };
  } catch {
    return null;
  }
}
