/** Rows as Adminium answers them, read into what a page can count on: MySQL and SQLite say 1 for a yes, and a key may be a number. */
export type Row = Record<string, unknown>;

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" ? String(v) : null);
export const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
export const yes = (v: unknown): boolean => v === true || v === 1 || v === "1";
/** A currency as Adminium reads it where somebody typed it: " gbp" is GBP. What is none is left as it stands. */
export const codeOf = (v: unknown): string | null => str(v)?.trim().toUpperCase() ?? null;
export const idOf = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));
/** The files of a column that holds one (its key), or a list of them. */
export function filesOf(v: unknown): { id: string; name: string | null }[] {
  let value = v;
  if (typeof v === "string" && v.startsWith("[")) {
    try {
      value = JSON.parse(v);
    } catch {
      return [];
    }
  }
  const one = (x: unknown): { id: string; name: string | null }[] =>
    typeof x === "string" && x !== "" ? [{ id: x, name: null }] : typeof x === "object" && x !== null && typeof (x as Row)["id"] === "string" ? [{ id: String((x as Row)["id"]), name: str((x as Row)["name"]) }] : [];
  return Array.isArray(value) ? value.flatMap(one) : one(value);
}

/** The most a person says about one picture. */
export const PICTURE_WORDS = 300;
/** What each of a row's pictures shows, by its place: `picture_words` holds a line for each that somebody described. */
export function pictureWords(v: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  for (const line of (str(v) ?? "").split("\n")) {
    const [, place, words] = /^([1-4])\. (.+)$/.exec(line.trim()) ?? [];
    if (place !== undefined) out[Number(place) - 1] = words!;
  }
  return out;
}
/** The same the other way: what a page writes. Null when nothing was said. The places move with the pictures: write both. */
export function pictureWordsOf(words: readonly (string | null | undefined)[]): string | null {
  const lines = words.slice(0, 4).flatMap((w, i) => {
    const one = (w ?? "").replace(/\s+/g, " ").trim().slice(0, PICTURE_WORDS).trim();
    return one === "" ? [] : [`${String(i + 1)}. ${one}`];
  });
  return lines.length === 0 ? null : lines.join("\n");
}
