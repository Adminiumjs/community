/** What somebody came for, kept in this browser while they open the link in their mail: a level, an invitation. */
const KEPT = "community-joining";
/** A link in a mail lasts minutes; a visitor who comes back days later starts anew. */
const LASTS = 3 * 86_400_000;

export interface Wanted { levelId: string | null; code: string | null }
const NOTHING: Wanted = { levelId: null, code: null };

/** An invitation's code as people type it: spaces and dashes are no part of it. */
export const codeOf = (typed: string | null | undefined): string | null => {
  const code = (typed ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 16);
  return code === "" ? null : code;
};
export function wanted(now = Date.now()): Wanted {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEPT) ?? "null") as (Wanted & { at: number }) | null;
    if (kept === null || typeof kept.at !== "number" || now - kept.at > LASTS) return NOTHING;
    return { levelId: typeof kept.levelId === "string" ? kept.levelId : null, code: codeOf(kept.code) };
  } catch {
    return NOTHING;
  }
}
export function want(more: Partial<Wanted>, now = Date.now()): void {
  try {
    globalThis.localStorage?.setItem(KEPT, JSON.stringify({ ...wanted(now), ...more, at: now }));
  } catch {
    // no storage: it lasts for this page
  }
}
export function forgetWanted(): void {
  try {
    globalThis.localStorage?.removeItem(KEPT);
  } catch {
    // nothing was kept
  }
}
