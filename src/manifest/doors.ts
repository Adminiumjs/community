/**
 * What Adminium calls each public door on the wire, worked out from `public.ts` as Adminium works it out: the table's real
 * name, with `_claimed` or `_verified` as the entry asks, and `_2`, `_3` … for a second of the same. The pages read the
 * result (`data/core/doors.json`, written with the manifest), so a page names a door by the name it has in `public.ts`.
 */
import { PUBLIC_ACCESS } from "./public.ts";

/** What Adminium gives at most where an entry says nothing. */
const LONGEST = 100;
/** How many rows each door gives at most, so that a page asks for no more, and for a whole list in as few steps as it can. */
export const doorPages = (): Record<string, number> => Object.fromEntries(PUBLIC_ACCESS.filter((e) => e.methods.includes("GET")).map((e) => [e.name ?? e.table, (e["pagination"] as { maxLimit?: number } | undefined)?.maxLimit ?? LONGEST]));

/**
 * The pictures a door behind a sign-in shows by an address (`client.pictureLinks`), by the door's name on the wire. Adminium's
 * own list of doors is for strangers, and leaves out every door behind the gate, so the pages carry this one.
 */
export const doorPictures = (key: string): Record<string, string[]> => {
  const names = doorNames(key);
  return Object.fromEntries(PUBLIC_ACCESS.filter((e) => e["level"] === "verified" && e["pictures"] !== undefined).map((e) => [names[e.name ?? e.table]!, e["pictures"] as string[]]));
};

export function doorNames(key: string): Record<string, string> {
  const taken = new Set<string>();
  const out: Record<string, string> = {};
  for (const entry of PUBLIC_ACCESS) {
    const real = `${key}_${entry.table}`;
    const own = entry["claimedBy"] !== undefined || entry["visibleWith"] !== undefined || entry["holds"] !== undefined;
    const base = entry["claim"] !== undefined || (own && entry["level"] !== "verified") ? `${real}_claimed` : own ? `${real}_verified` : real;
    let ref = base;
    for (let n = 2; taken.has(ref); n += 1) ref = `${base}_${String(n)}`;
    taken.add(ref);
    const name = entry.name ?? entry.table;
    if (out[name] !== undefined) throw new Error(`two doors are called "${name}"`);
    out[name] = ref;
  }
  return out;
}
