/** What people write, taken apart for the page: words, links to the web, and names. Never markup: it is always shown as text. */
import type { Named } from "./people.ts";
import { namesIn } from "./names.ts";

export type Part = { kind: "text"; text: string } | { kind: "link"; text: string; href: string; host: string } | { kind: "name"; text: string; cardId: string };

/** An address a press may open: the web only, no name or password in it, or null. */
export function safeLink(raw: string): { href: string; host: string } | null {
  if (!/^https?:\/\//i.test(raw.trim())) return null;
  try {
    const url = new URL(raw.trim());
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username !== "" || url.password !== "" || !url.hostname.includes(".")) return null;
    return { href: url.href, host: url.hostname.replace(/^www\./, "") };
  } catch {
    return null;
  }
}
/** Signs that turn the direction of a line, or are not seen: with them an address can look like another one. */
const UNSEEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/;
const LINK = /https?:\/\/[^\s<>"'`]+/gi;
/** What a sentence puts after an address belongs to the sentence. */
function trimmed(raw: string): string {
  let end = raw.replace(/[.,;:!?…]+$/, "");
  while (/[)\]}]$/.test(end) && end.split(/[([{]/).length < end.split(/[)\]}]/).length) end = end.slice(0, -1).replace(/[.,;:!?…]+$/, "");
  return end;
}

export function partsOf(text: string, names: readonly Named[] = []): Part[] {
  const marks: { from: number; to: number; part: Part }[] = [];
  for (const m of text.matchAll(LINK)) {
    const shown = trimmed(m[0]);
    const link = UNSEEN.test(shown) ? null : safeLink(shown);
    if (link !== null) marks.push({ from: m.index, to: m.index + shown.length, part: { kind: "link", text: shown, ...link } });
  }
  for (const { at, named } of namesIn(text, names)) if (!marks.some((m) => at >= m.from && at < m.to)) marks.push({ from: at, to: at + 1 + named.name.length, part: { kind: "name", text: `@${named.name}`, cardId: named.cardId } });
  marks.sort((a, b) => a.from - b.from);
  const out: Part[] = [];
  let at = 0;
  for (const m of marks) {
    if (m.from > at) out.push({ kind: "text", text: text.slice(at, m.from) });
    out.push(m.part);
    at = m.to;
  }
  if (at < text.length) out.push({ kind: "text", text: text.slice(at) });
  return out;
}
