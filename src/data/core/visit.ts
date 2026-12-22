/** When somebody was here before: what is newer than that is new to them. */
import type { MemberPort } from "./port.ts";
import { str } from "./rows.ts";

/** Away this long, and coming back is a new visit; a second tab or a reload before that is still the same one. */
const AWAY = 30 * 60_000;

/** Whose visit this open page has counted already. */
const counted = new WeakMap<MemberPort, string>();
/**
 * Counts a visit, once for each person while the page is open. Adminium stamps when it was; the one before is kept beside it.
 * The start asks this (`state/app.ts`), whichever page was opened. True: it was a new one.
 */
export async function startVisit(port: MemberPort): Promise<boolean> {
  if (!port.signedIn()) return false;
  const [person] = (await port.page("people", { limit: 1 })).rows;
  if (person === undefined) return false;
  const id = String(person["id"]);
  if (counted.get(port) === id) return false;
  counted.set(port, id);
  const last = str(person["seen_at"]);
  if (last !== null && port.now() - Date.parse(last) < AWAY) return false;
  await port.change("me", id, { visit: Math.floor(port.now() / 60_000) % 2_000_000_000, ...(last === null ? {} : { seen_before: last }) });
  return true;
}
