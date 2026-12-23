/** One wish handed from a page to the next, where an address has no place for it. Taken once. */
import { carry } from "../../lib/pieces.tsx";

export type Wish = { what: "change"; levelId: string } | { what: "cancel" } | { what: "message"; subject: string; noticeId: string | null };
let held: Wish | null = null;
carry<Wish>("wish", () => held ?? undefined, (kept) => {
  held = kept;
});
export const hand = (wish: Wish): void => {
  held = wish;
};
export function take<K extends Wish["what"]>(what: K): Extract<Wish, { what: K }> | null {
  if (held?.what !== what) return null;
  const wish = held as Extract<Wish, { what: K }>;
  held = null;
  return wish;
}
