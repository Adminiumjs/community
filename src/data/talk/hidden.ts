/** People somebody would rather not see. Only their own pages know; nobody is told, the team included. */
import type { MemberPort } from "../core/port.ts";
import { idOf, yes, type Row } from "../core/rows.ts";

/** By the person's number: the row that hides them. */
export type Hidden = ReadonlyMap<string, string>;
export async function readHidden(port: MemberPort): Promise<Map<string, string>> {
  return new Map((await port.all("hidden_people")).filter((r) => yes(r["on"])).map((r) => [idOf(r["hidden_id"]) ?? "", String(r["id"])]));
}
export async function hidePerson(port: MemberPort, personId: string): Promise<void> {
  const before = (await port.all("hidden_people")).find((r) => idOf(r["hidden_id"]) === personId);
  if (before === undefined) await port.make("hidden_people", { hidden_id: personId });
  else if (!yes(before["on"])) await port.change("show_again", String(before["id"]), { on: true });
}
export async function showPerson(port: MemberPort, personId: string): Promise<void> {
  const row = (await readHidden(port)).get(personId);
  if (row !== undefined) await port.change("show_again", row, { on: false });
}
export const byHidden = (hidden: Hidden, row: Row): boolean => !yes(row["by_team"]) && hidden.has(idOf(row["person_id"]) ?? "");
