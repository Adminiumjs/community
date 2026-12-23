/** People somebody would rather not see. Only their own pages know; nobody is told, the team included. */
import type { MemberPort } from "../core/port.ts";
import { idOf, yes, type Row } from "../core/rows.ts";

/** By the person's number: the row that hides them, and their card. */
export type Hidden = ReadonlyMap<string, { row: string; cardId: string | null }>;
export async function readHidden(port: MemberPort): Promise<Hidden> {
  return new Map((await port.all("hidden_people")).filter((r) => yes(r["on"])).map((r) => [idOf(r["hidden_id"]) ?? "", { row: String(r["id"]), cardId: idOf(r["profile_id"]) }]));
}
/** By their card: it is what a member sees of somebody else, and Adminium lets nobody name what they do not see. */
export async function hidePerson(port: MemberPort, cardId: string): Promise<void> {
  const before = (await port.all("hidden_people")).find((r) => idOf(r["profile_id"]) === cardId);
  if (before === undefined) await port.make("hidden_people", { profile_id: cardId });
  else if (!yes(before["on"])) await port.change("show_again", String(before["id"]), { on: true });
}
export async function showPerson(port: MemberPort, personId: string): Promise<void> {
  const by = (await readHidden(port)).get(personId);
  if (by !== undefined) await port.change("show_again", by.row, { on: false });
}
export const byHidden = (hidden: Hidden, row: Row): boolean => !yes(row["by_team"]) && hidden.has(idOf(row["person_id"]) ?? "");
