/** Spaces as the pages for posts, events and the library need them: whom each opens to, and who would hear of something new. */
import type { TeamPort } from "../../staff/port.ts";
import { num, str } from "../core/rows.ts";
import { rulesOf, type SpaceRules } from "../run/who.ts";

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

export { countHears } from "../run/hears.ts";
