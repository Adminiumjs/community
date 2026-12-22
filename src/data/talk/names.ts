/** Names in a text: `@` and a name as it stands on a card. The card is what is written down beside the post. */
import type { Named } from "./people.ts";

export const MOST_NAMES = 10;
/** After an `@` at a word's start: the longest name that fits there. */
function nameAt(text: string, at: number, byLength: readonly Named[]): Named | null {
  if (text[at] !== "@" || (at > 0 && /[\p{L}\p{N}@]/u.test(text[at - 1]!))) return null;
  return byLength.find((n) => text.startsWith(n.name, at + 1) && !/[\p{L}\p{N}]/u.test(text[at + 1 + n.name.length] ?? "")) ?? null;
}
const longest = (all: readonly Named[]) => [...all].sort((a, b) => b.name.length - a.name.length);
export function namesIn(text: string, all: readonly Named[]): { at: number; named: Named }[] {
  if (!text.includes("@")) return [];
  const byLength = longest(all);
  const out: { at: number; named: Named }[] = [];
  for (let at = text.indexOf("@"); at !== -1; at = text.indexOf("@", at + 1)) {
    const named = nameAt(text, at, byLength);
    if (named !== null) out.push({ at, named });
  }
  return out;
}
/** The cards named, each once, ten at most, and never one's own. */
export function cardsNamed(text: string, all: readonly Named[], me: string): string[] {
  return [...new Set(namesIn(text, all).filter((n) => n.named.personId !== me).map((n) => n.named.cardId))].slice(0, MOST_NAMES);
}
/** What is being typed after the last `@` before the caret, or null: "Jo" in "look, @Jo|". */
export function typedName(text: string, caret: number): { from: number; typed: string } | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf("@");
  if (at === -1 || (at > 0 && /[\p{L}\p{N}]/u.test(before[at - 1]!))) return null;
  const typed = before.slice(at + 1);
  return typed.length > 40 || typed.includes("\n") ? null : { from: at, typed };
}
export function matching(all: readonly Named[], typed: string, most = 6): Named[] {
  const t = typed.trim().toLocaleLowerCase();
  const hit = (n: Named) => n.name.toLocaleLowerCase().split(/\s+/).some((w) => w.startsWith(t)) || n.name.toLocaleLowerCase().startsWith(t);
  return all.filter(hit).slice(0, most);
}
/** "Samuel" of "Samuel Brandt": how the pages speak of somebody once their whole name was said. */
export const firstOf = (name: string | null): string | null => (name === null ? null : (name.trim().split(/\s+/)[0] ?? name));
