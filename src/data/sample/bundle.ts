/**
 * The bundle an owner adds from Adminium: `seeds/community.sample.json`, in the `adminium.sample/1` format. `buildSample()` is
 * pure, given the drawings' digests: the committed file is compared with a fresh one.
 *
 * TIME. Everything is counted back from the day it is added, at the same time of day; what happened today is counted in
 * minutes from now, so nothing lies in the future that has already been said.
 */
import { TABLES } from "../../manifest/tables.ts";
import { samplePeople, sampleRows, SAMPLE_NOW } from "./harbour.ts";
import { drawingOf } from "./pictures.ts";
import { linked, type Cell } from "./worked.ts";

export const SAMPLE_FORMAT = "adminium.sample/1";
export const SAMPLE_FILE = "seeds/community.sample.json";

type Value = Cell | Record<string, unknown> | unknown[];
export interface SampleBundle { format: string; app: string; assets: Record<string, { file: string; sha256: string }>; tables: { ref: string; rows: Record<string, Value>[] }[] }

const minutes = (moment: string) => Date.parse(`${moment.replace(" ", "T")}${moment.length === 10 ? "T00:00" : ""}:00Z`) / 60_000;
const today = SAMPLE_NOW.slice(0, 10);
const daysFrom = (date: string) => Math.round((minutes(date) - minutes(today)) / 1440);
/** Hiding is only for a post that is shown, and the sample's hidden one is hidden already: its row would be refused. */
export const LEFT_OUT = "hides";
const ONE_OF = ["settings", "house_rules"];
/** Adminium hands these out itself. */
const HANDED_OUT = ["code", "sequence"];
/**
 * Links to a row that itself needs this one first: a sample is written once, in order, so these stay empty. The posts come
 * without their most helpful answer, and the levels without the copy of their offer, which the level's page writes when saved.
 */
const COMES_LATER: Record<string, string[]> = { posts: ["helpful_id", "helped_by_id", "helped_profile_id"], levels: ["offer_id"] };

function moment(cell: string): Record<string, unknown> {
  const days = daysFrom(cell.slice(0, 10));
  if (days !== 0) return { "@day": days, "@time": cell.slice(11, 16) };
  const ago = minutes(SAMPLE_NOW) - minutes(cell);
  return ago >= 0 ? { "@ago": `PT${String(ago)}M` } : { "@in": `PT${String(-ago)}M` };
}

export function buildSample(sha256: (picture: string) => string): SampleBundle {
  const staff = new Set(samplePeople().map((p) => p.key));
  const assets: SampleBundle["assets"] = {};
  const asset = (name: string) => {
    assets[name] ??= { file: `seeds/pictures/${name}.jpg`, sha256: sha256(name) };
    return { "@asset": name };
  };
  const tables = [...sampleRows()].filter(([ref]) => ref !== LEFT_OUT).map(([ref, rows]) => {
    const columns = new Map(TABLES.find((t) => t.ref === ref)?.columns.map((c) => [c.ref, c]));
    return {
      ref,
      rows: rows.map((row) => {
        // The owner's first visit made these already: theirs stay.
        const out: Record<string, Value> = ONE_OF.includes(ref) ? { "@onlyIfEmpty": true } : {};
        for (const [key, cell] of Object.entries(row)) {
          if (key === "@label") {
            out[key] = cell;
            continue;
          }
          const column = columns.get(key);
          if (column === undefined) throw new Error(`${ref} has no column "${key}"`);
          if (cell === null || COMES_LATER[ref]?.includes(key) === true || HANDED_OUT.some((rule) => column.rules?.[rule] !== undefined)) continue;
          // What the column holds by itself is left out, but for a yes or no, which a rule may ask about.
          if (cell === column.default && column.type !== "bool" && column.rules?.["formula"] === undefined && column.rules?.["rollup"] === undefined) continue;
          const to = linked(cell);
          const drawing = drawingOf(cell);
          if (to !== null) out[key] = { "@ref": to };
          else if (drawing !== null) out[key] = asset(drawing);
          // A list of pictures takes no file from a sample yet: the posts come without theirs.
          else if (Array.isArray(cell)) continue;
          else if (typeof cell === "string" && cell.startsWith("@") && staff.has(cell.slice(1))) out[key] = { "@person": cell.slice(1) };
          else if (column.type === "timestamptz") out[key] = moment(cell as string);
          else if (column.type === "date") out[key] = { "@day": daysFrom((cell as string).slice(0, 10)) };
          else out[key] = cell;
        }
        return out;
      }),
    };
  });
  return { format: SAMPLE_FORMAT, app: "community", assets, tables };
}
