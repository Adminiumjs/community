/**
 * Asking the server for one page of a long list, and how many rows there are in all. A port that answers pages itself is asked;
 * one that does not yet reads the rows and they are cut here, so the pages are the same either way.
 */
import type { Row, RowsQuery, TeamPort } from "../../staff/port.ts";
import { filesOf, str, yes } from "../core/rows.ts";

/** A condition every list takes. */
export type Plain = NonNullable<RowsQuery["where"]>[number];
export interface Condition { column: string; op: Plain["op"] | "ilike" | "is_null" | "not_null"; value?: unknown }
export interface PageQuery {
  /** Every condition holds. */
  where?: Condition[];
  /** And one of these is enough. */
  any?: Condition[];
  order?: string;
  offset?: number;
  /** At most 200. */
  limit?: number;
}
export interface Paged { rows: Row[]; total: number }
type Paging = { page?: (table: string, query: PageQuery) => Promise<Paged> };

export const eq = (column: string, value: unknown): Plain => ({ column, op: "eq", value });
export const oneOf = (column: string, value: readonly unknown[]): Plain => ({ column, op: "in", value: [...value] });

const PLAIN: readonly string[] = ["eq", "neq", "gt", "gte", "lt", "lte", "in"];
export function meets(row: Row, { column, op, value }: Condition): boolean {
  const v = row[column] ?? null;
  if (op === "is_null") return v === null;
  if (op === "not_null") return v !== null;
  if (v === null) return op === "neq";
  if (op === "in") return (value as unknown[]).map(String).includes(String(v));
  if (op === "ilike") {
    const parts = String(value).toLowerCase().split("%").filter((p) => p !== "");
    return parts.every((p) => String(v).toLowerCase().includes(p));
  }
  if (typeof v === "boolean" || typeof value === "boolean") return op === "eq" ? yes(v) === yes(value) : yes(v) !== yes(value);
  if (op === "eq") return String(v) === String(value);
  if (op === "neq") return String(v) !== String(value);
  const [a, b] = [v as string | number, value as string | number];
  return op === "gt" ? a > b : op === "gte" ? a >= b : op === "lt" ? a < b : a <= b;
}
export async function askPage(port: TeamPort, table: string, query: PageQuery = {}): Promise<Paged> {
  const { where = [], any = [], order, offset = 0, limit = 50 } = query;
  if (where.some((w) => w.op === "in" && (w.value as unknown[]).length === 0)) return { rows: [], total: 0 };
  const paging = (port as TeamPort & Paging).page;
  if (paging !== undefined) return paging.call(port, table, { ...query, offset, limit });
  const plain = where.filter((w) => PLAIN.includes(w.op)) as Plain[];
  const rows = (await port.rows(table, { where: plain, ...(order === undefined ? {} : { order }) })).filter((r) => where.every((w) => meets(r, w)) && (any.length === 0 || any.some((w) => meets(r, w))));
  return { rows: rows.slice(offset, offset + limit), total: rows.length };
}
/** What somebody typed, as a pattern. A percent sign of theirs is no pattern. */
export const like = (typed: string): string => `%${typed.trim().replaceAll("%", "")}%`;

/** Somebody as the team knows them: the name on their card, else the one they signed in with. */
export interface Face { id: string; name: string | null; email: string | null; picture: string | null }
export async function readFaces(port: TeamPort, ids: readonly (string | null)[]): Promise<Map<string, Face & { person: Row; card: Row | null }>> {
  const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
  if (wanted.length === 0) return new Map();
  const [people, cards] = await Promise.all([port.rows("people", { where: [oneOf("id", wanted)] }), port.rows("profiles", { where: [oneOf("person_id", wanted)] })]);
  return new Map(people.map((person) => {
    const id = String(person["id"]);
    const card = cards.find((c) => String(c["person_id"]) === id) ?? null;
    return [id, { ...faceOf(person, card), person, card }];
  }));
}
export const faceOf = (person: Row, card: Row | null): Face => ({
  id: String(person["id"]), name: str(card?.["name"]) ?? str(person["name"]), email: str(person["email"]), picture: filesOf(card?.["picture"])[0]?.id ?? null,
});
/** Who of the team stands behind an account's number: by their card. Null when nobody can say. */
export async function readTeamNames(port: TeamPort): Promise<(userId: unknown) => string | null> {
  const cards = await port.rows("team");
  const names = new Map(cards.filter((c) => c["user_id"] != null).map((c) => [String(c["user_id"]), str(c["name"])]));
  return (id) => (id === null || id === undefined ? null : (names.get(String(id)) ?? null));
}
/** The server answered and said no, which is something else than a line that is down. */
export const refusedBy = (error: unknown): boolean => {
  const { status } = error as { status?: unknown };
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429;
};
