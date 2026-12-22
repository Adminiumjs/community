/** The people who chose to be found, and what somebody wrote. */
import type { MemberPort } from "../core/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";
import { wholeList } from "./people.ts";

export interface Tile { cardId: string; personId: string; name: string; place: string | null; about: string | null; askMe: string | null; helped: number; since: string | null }
/** Fewer than this: said so, and nothing to filter. */
export const FEW = 5;
export async function readMembers(port: MemberPort): Promise<Tile[]> {
  return (await wholeList(port, "member_list", 49)).flatMap((r) => {
    const name = str(r["name"]);
    return name === null ? [] : [{ cardId: String(r["id"]), personId: String(r["person_id"]), name, place: str(r["place"]), about: str(r["about"]), askMe: str(r["ask_me"]), helped: num(r["helped"]) ?? 0, since: str(r["created_at"]) }];
  });
}
export const called = (name: string, typed: string): boolean => name.toLocaleLowerCase().split(/\s+/).some((w) => w.startsWith(typed.trim().toLocaleLowerCase())) || name.toLocaleLowerCase().startsWith(typed.trim().toLocaleLowerCase());

export interface MyCard { id: string; name: string; place: string; about: string; askMe: string; link: string; listed: boolean; picture: string | null; state: string }
export async function readMyCard(port: MemberPort): Promise<MyCard | null> {
  const [r] = (await port.page("my_card", { limit: 1 })).rows;
  if (r === undefined) return null;
  const text = (k: string) => str(r[k]) ?? "";
  return { id: String(r["id"]), name: text("name"), place: text("place"), about: text("about"), askMe: text("ask_me"), link: text("link"), listed: yes(r["listed"]), picture: str(r["picture"]), state: str(r["state"]) ?? "shown" };
}
/** Asked once: the answer is on the card, and that it was asked on this device. */
export const askedKey = (me: string): string => `community.list-asked.${me}`;
export const ofPerson = (row: Row, personId: string): boolean => !yes(row["by_team"]) && idOf(row["person_id"]) === personId;
/** The rule the name keeps on Adminium: at most four digits, no address. */
export const nameProblem = (name: string): "empty" | "digits" | null => (name.trim() === "" ? "empty" : (name.match(/\d/g)?.length ?? 0) > 4 ? "digits" : null);
