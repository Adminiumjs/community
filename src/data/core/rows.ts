/** Rows as Adminium answers them, read into what a page can count on: MySQL and SQLite say 1 for a yes, and a key may be a number. */
export type Row = Record<string, unknown>;

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" ? String(v) : null);
export const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
export const yes = (v: unknown): boolean => v === true || v === 1 || v === "1";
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
