/** When somebody was here before: what is newer than that is new to them. */
import type { MemberPort } from "../core/port.ts";
import { str } from "../core/rows.ts";

/** Away this long, and coming back is a new visit; a second tab or a reload before that is still the same one. */
const AWAY = 30 * 60_000;

const asked = new WeakSet<MemberPort>();
/** Counts a visit, once while the page is open. Adminium stamps when it was; the one before is kept beside it. True: it was a new one. */
export async function startVisit(port: MemberPort): Promise<boolean> {
  if (asked.has(port) || !port.signedIn()) return false;
  asked.add(port);
  const [person] = (await port.page("people", { limit: 1 })).rows;
  if (person === undefined) return false;
  const last = str(person["seen_at"]);
  if (last !== null && port.now() - Date.parse(last) < AWAY) return false;
  await port.change("me", String(person["id"]), { visit: Math.floor(port.now() / 60_000) % 2_000_000_000, ...(last === null ? {} : { seen_before: last }) });
  return true;
}
/** "Mark all as seen": from now on only what comes later is new. */
export const seenNow = (port: MemberPort, me: string): Promise<unknown> => port.change("me", me, { seen_before: new Date(port.now()).toISOString() });
