/** Who would hear of something new in a space: counted by the server, so it is two requests however many people are in. */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, yes } from "../core/rows.ts";
import { eq, oneOf } from "../people/ask.ts";
import { countOf, IN, rowsOf } from "./crowd.ts";
import { rulesOf, RUNNING } from "./who.ts";

/**
 * How many get a mail when the team tells everybody of a space about something: who sees it and has not switched such mails
 * off. The same people Adminium writes to (`src/manifest/outbox.ts`, `news`); null while the community sends no mails at all.
 */
export async function countHears(port: TeamPort, spaceId: string): Promise<number | null> {
  const wants = [oneOf("state", IN), { column: "let_in_at", op: "not_null" as const }, eq("announce_mails", true)];
  const listed = [eq("space_id", spaceId), { column: "left_at", op: "is_null" as const }];
  const a = await port.ask({
    space: { table: "spaces", where: [eq("id", spaceId)], most: 1 }, opens: { table: "level_spaces", where: [eq("space_id", spaceId)] }, settings: { table: "settings", most: 1 },
    all: { table: "admissions", where: wants, count: true }, list: { table: "space_people", where: listed },
  });
  const [space] = rowsOf(a.space);
  if (space === undefined || !yes(rowsOf(a.settings)[0]?.["mails_on"])) return null;
  const rules = rulesOf(space, rowsOf(a.opens));
  if (rules.access === "all") return rules.open ? countOf(a.all) : 0;
  const rows = rowsOf(a.list).length < 200 ? rowsOf(a.list) : await port.rows("space_people", { where: listed });
  const ids = rows.map((l) => idOf(l["person_id"])).filter((id): id is string => id !== null);
  const levels = rules.access === "levels" ? rules.levels : [];
  if (rules.access === "levels" && !rules.open) return 0;
  const runs = [oneOf("status", RUNNING), oneOf("level_id", levels), oneOf("person_id.standing", IN), eq("person_id.announce_mails", true)];
  const parts = Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) => ids.slice(i * 200, (i + 1) * 200));
  const b = await port.ask({
    byLevel: { table: "memberships", where: runs, count: true },
    ...Object.fromEntries(parts.flatMap((part, i) => [[`list${String(i)}`, { table: "admissions", where: [oneOf("person_id", part), ...wants], count: true as const }], [`both${String(i)}`, { table: "memberships", where: [oneOf("person_id", part), ...runs], count: true as const }]])),
  });
  // On the list and on such a level: one mail.
  return Object.entries(b).reduce((n, [key, x]) => n + (key.startsWith("both") ? -countOf(x) : countOf(x)), 0);
}
