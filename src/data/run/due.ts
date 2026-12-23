/** Changes that were announced to the people on a level, and whose day has come. */
import type { Question, TeamPort } from "../../staff/port.ts";
import { dayIn } from "../../i18n/format.ts";
import { eq } from "../people/ask.ts";
import { str, yes, type Row } from "../core/rows.ts";

export interface Due { id: string; title: string; from: string; worse: boolean; levels: string[] }
export const DUE = (today: string) =>
  ({
    notices: { table: "change_notices", where: [eq("state", "sent"), { column: "effective_on", op: "lte" as const, value: today }], order: "effective_on.desc,id.desc" },
    about: { table: "notice_levels", order: "id.desc" },
    offers: { table: "offer_copies", order: "id.desc" },
  }) satisfies Record<string, Question>;
/** A level that was saved on that day or after it has the change. */
export function dueOf(port: TeamPort, { notices, about, offers }: { notices: Row[]; about: Row[]; offers: Row[] }): Due[] {
  return notices
    .map((n): Due => ({ id: String(n["id"]), title: str(n["title"]) ?? "", from: String(n["effective_on"]).slice(0, 10), worse: yes(n["worse"]), levels: about.filter((a) => String(a["notice_id"]) === String(n["id"])).map((a) => String(a["level_id"])) }))
    .filter((n) => n.levels.some((l) => !offers.some((o) => String(o["level_id"]) === l && dayIn(String(o["from_at"] ?? o["created_at"]), port.zone()) >= n.from)))
    .sort((a, b) => a.from.localeCompare(b.from));
}
