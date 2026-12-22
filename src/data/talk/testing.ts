/**
 * What the sample needs for these tests. Tests only.
 *
 * `mendLinks` makes the sample one that can be written to: it reads a link's table from the wrong place in
 * the manifest, so a post somebody writes there stands in no space and is refused. It goes once the sample reads it right.
 *
 * `withAnswers` is the sample as it will be once other people's answers can be read: the door they come through, judged as the posts' own gate
 * judges it.
 */
import type { Door, MemberPort } from "../core/port.ts";
import { idOf, type Row } from "../core/rows.ts";
import { TABLES } from "../../manifest/tables.ts";
import { World } from "../sample/memory.ts";
import { link, type Row as Cells } from "../sample/worked.ts";
import { ANSWERS_DOOR } from "./answers.ts";

interface Inside { labels: Map<string, string>; taken(table: string, values: Record<string, unknown>): Cells }
/** A link by the name of its row, whichever way the sample reads it. */
export function mendLinks(): void {
  const world = World.prototype as unknown as Inside & { mended?: true };
  if (world.mended === true) return;
  world.mended = true;
  const before = world.taken;
  world.taken = function taken(this: Inside, table, values) {
    const out = before.call(this, table, values);
    for (const c of TABLES.find((t) => t.ref === table)!.columns) {
      const label = c.references === undefined || !(c.ref in values) ? undefined : this.labels.get(`${c.references}/${String(values[c.ref])}`);
      if (label !== undefined) out[c.ref] = link(label);
    }
    return out;
  };
}

export function withAnswers<P extends MemberPort & { world: World }>(port: P): P {
  const shown = async (): Promise<Row[]> => {
    const posts = new Set((await port.all("feed")).map((p) => String(p["id"])));
    return port.world.list("comments").map((r) => port.world.open("comments", r)).filter((r) => r["state"] === "shown" && posts.has(idOf(r["post_id"]) ?? ""))
      .sort((a, b) => Date.parse(String(b["created_at"])) - Date.parse(String(a["created_at"])));
  };
  return {
    ...port,
    page: async (door: Door, at: { offset?: number; limit?: number; where?: Record<string, string> } = {}) => {
      if (door !== ANSWERS_DOOR) return port.page(door, at);
      const { offset = 0, limit = 20, where = {} } = at;
      const rows = (await shown()).filter((r) => Object.entries(where).every(([k, v]) => idOf(r[k]) === v));
      return { rows: rows.slice(offset, offset + limit), more: rows.length > offset + limit };
    },
    file: async (door: Door, id: string, column: string, file?: string) => port.file(door === ANSWERS_DOOR ? "my_answers" : door, id, column, file),
  };
}
