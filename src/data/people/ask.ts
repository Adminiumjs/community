/** Asking the server for one page of a long list, and who the people in it are. */
import type { Condition, PageQuery, Row, TeamPort } from "../../staff/port.ts";
import { filesOf, idOf, str, yes } from "../core/rows.ts";

export type { Condition };
export const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
export const oneOf = (column: string, value: readonly unknown[]): Condition => ({ column, op: "in", value: [...value] });
/** One page, always in an order that tells two rows apart. */
export const askPage = (port: TeamPort, table: string, { order, ...query }: PageQuery = {}): Promise<{ rows: Row[]; total: number }> => port.page(table, { ...query, order: order === undefined ? "id.asc" : `${order},id.asc` });
/** What somebody typed, as a pattern. The signs that mean something in one stand for any letter there. */
export const like = (typed: string): string => `%${typed.trim().replace(/[%\\]/g, "_")}%`;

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
/** A name without what the eye passes over: case, spaces, dots, wide letters. */
const plainName = (name: string): string => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export interface Namesakes {
  /** The name on the team's card that this person goes by too, or null. Whoever has the card themselves is nobody's namesake. */
  of(personId: string, name: string | null): string | null;
  /** Everybody whose card says a name of the team's. */
  ids(): Promise<string[]>;
}
/** Nobody is refused a name. A member who goes by one of the team's is pointed out to the team, who may know better. */
export async function readNamesakes(port: TeamPort): Promise<Namesakes> {
  const team = (await port.rows("team")).filter((c) => yes(c["active"]) && plainName(str(c["name"]) ?? "") !== "");
  const of = (personId: string, name: string | null): string | null => {
    const said = plainName(name ?? "");
    if (said === "" || team.some((c) => idOf(c["person_id"]) === personId)) return null;
    return str(team.find((c) => plainName(str(c["name"])!) === said)?.["name"]);
  };
  return {
    of,
    ids: async () => (team.length === 0 ? [] : (await port.rows("profiles", { any: team.slice(0, 20).map((c) => ({ column: "name", op: "ilike" as const, value: like(str(c["name"])!) })), most: 200 })).filter((p) => of(String(p["person_id"]), str(p["name"])) !== null).map((p) => String(p["person_id"]))),
  };
}
/** The server answered and said no, which is something else than a line that is down. */
export const refusedBy = (error: unknown): boolean => {
  const { status } = error as { status?: unknown };
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429;
};
