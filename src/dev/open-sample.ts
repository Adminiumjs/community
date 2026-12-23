/**
 * The sample as an address asks for it, for looking at a screen; only the sample build carries it. `?as=jonas` signs in as
 * somebody of the sample, `?side=team&as=ben` as somebody of its team, `?now=2027-01-14T18:05` moves the clock (on the wall in
 * Hamburg), `?offline` answers nothing, `?empty` is a community on its first evening, with no row in it,
 * `?look=soft` wears another look.
 */
import { toIso } from "../data/sample/harbour.ts";
import { sampleMember, sampleTeam, World } from "../data/sample/memory.ts";

const FILES = import.meta.glob<string>("../../seeds/pictures/*.jpg", { eager: true, query: "?url", import: "default" });
export const PICTURES = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.split("/").at(-1)!.replace(".jpg", ""), url]));

function world(ask: URLSearchParams): World {
  const made = new World({ empty: ask.has("empty") });
  const look = ask.get("look");
  const [settings] = made.list("settings");
  if (look !== null && settings !== undefined) settings["look"] = look;
  const now = ask.get("now");
  if (now !== null) made.now = Date.parse(toIso(now.replace("T", " ")));
  return made;
}
export const openSampleMember = (ask: URLSearchParams) => sampleMember({ world: world(ask), as: ask.get("as"), offline: ask.has("offline"), pictures: PICTURES });
export const openSampleTeam = (ask: URLSearchParams) => sampleTeam({ world: world(ask), as: ask.get("as") ?? "mara", offline: ask.has("offline"), pictures: PICTURES });
