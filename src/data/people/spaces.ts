/** Spaces as the pages for posts, events and the library need them: whom each opens to, and who would hear of something new. */
import type { TeamPort } from "../../staff/port.ts";
import { num, str, yes } from "../core/rows.ts";
import { onList, readPeople, rulesOf, sees, type SpaceRules } from "../run/who.ts";
import { eq } from "./ask.ts";

export interface Place {
  id: string;
  name: string;
  kind: string;
  open: boolean;
  /** Everybody who was let in, the people on these levels, or only the names on its list. */
  access: SpaceRules["access"];
  levels: string[];
}
export async function readPlaces(port: TeamPort): Promise<Place[]> {
  const [spaces, opens, levels] = await Promise.all([port.rows("spaces"), port.rows("level_spaces"), port.rows("levels")]);
  const names = new Map(levels.map((l) => [String(l["id"]), str(l["name"]) ?? ""]));
  return spaces
    .filter((s) => s["kind"] !== "members")
    .sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || Number(a["id"]) - Number(b["id"]))
    .map((s): Place => {
      const rules = rulesOf(s, opens);
      return { id: String(s["id"]), name: str(s["name"]) ?? "", kind: str(s["kind"]) ?? "talk", open: rules.open, access: rules.access, levels: rules.access === "levels" ? rules.levels.map((l) => names.get(l) ?? "").filter((n) => n !== "") : [] };
    });
}

/**
 * How many get a mail when the team tells everybody of a space about something: who sees it and has not switched such mails
 * off. The same people Adminium writes to (`src/manifest/outbox.ts`, `news`); null while the community sends no mails at all.
 */
export async function countHears(port: TeamPort, spaceId: string): Promise<number | null> {
  const [[space], opens, people, off, [settings]] = await Promise.all([
    port.rows("spaces", { where: [eq("id", spaceId)], most: 1 }), port.rows("level_spaces", { where: [eq("space_id", spaceId)] }), readPeople(port),
    port.rows("people", { where: [eq("announce_mails", false)] }), port.rows("settings", { most: 1 }),
  ]);
  if (space === undefined || !yes(settings?.["mails_on"])) return null;
  const quiet = new Set(off.map((p) => String(p["id"])));
  const rules = rulesOf(space, opens);
  const hears = (p: (typeof people)[number]) => (rules.access === "all" ? rules.open : rules.access === "levels" ? sees(p, rules) : onList(p, rules));
  return people.filter((p) => !quiet.has(p.id) && hears(p)).length;
}
