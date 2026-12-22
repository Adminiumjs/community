/**
 * What somebody is writing, kept on this device under their own number until it is in: through a lost line, a reload, a lost
 * sign-in. Words only. A picture has to be chosen again after a reload, and the page says so.
 */
export interface Draft {
  spaceId: string | null;
  title: string;
  body: string;
  film: string;
  /** Pictures and files that were with it. They are not kept: this is how many to choose again. */
  files: number;
  /** When it was first sent without an answer coming back: it may be in already. */
  tried: string | null;
}
export const NO_DRAFT: Draft = { spaceId: null, title: "", body: "", film: "", files: 0, tried: null };
export const isEmpty = (d: Draft): boolean => d.title.trim() === "" && d.body.trim() === "" && d.film.trim() === "";

/** Where storage is shut (a private window), the page's own memory: better than nothing. */
const own = new Map<string, string>();
export function readKept(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? own.get(key) ?? null;
  } catch {
    return own.get(key) ?? null;
  }
}
export function keep(key: string, value: string | null): void {
  if (value === null) own.delete(key);
  else own.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The page's memory holds it.
  }
}
export const forgetMemory = (): void => own.clear();

/** `slot`: "new" for a new post, "edit:7" for one being changed, "answer:7" for an answer under a post. */
export const draftKey = (personId: string, slot: string): string => `community.draft.${personId}.${slot}`;
export function readDraft(key: string): Draft {
  try {
    const held = JSON.parse(readKept(key) ?? "null") as Partial<Draft> | null;
    if (held === null || typeof held !== "object") return NO_DRAFT;
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    return { spaceId: typeof held.spaceId === "string" ? held.spaceId : null, title: text(held.title), body: text(held.body), film: text(held.film), files: typeof held.files === "number" ? held.files : 0, tried: typeof held.tried === "string" ? held.tried : null };
  } catch {
    return NO_DRAFT;
  }
}
export const keepDraft = (key: string, draft: Draft): void => keep(key, isEmpty(draft) ? null : JSON.stringify(draft));
export const dropDraft = (key: string): void => keep(key, null);
