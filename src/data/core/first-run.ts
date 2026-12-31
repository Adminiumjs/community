/**
 * What the owner's first visit makes: the settings row, and four spaces to start in. Each is made only when it is missing, so
 * a visit that broke off half way is finished by the next one, and what the owner renamed or closed is never made again.
 *
 * The members' space holds the name cards, so without it nobody gets one.
 */
import type { TeamPort } from "../../staff/port.ts";
import { idOf, type Row } from "./rows.ts";

export interface FirstWords {
  hello: string; helloAbout: string;
  talk: string; talkAbout: string;
  news: string; newsAbout: string;
  members: string;
}
export async function firstRun(port: TeamPort, words: FirstWords): Promise<Row | null> {
  const [settings] = await port.rows("settings", { most: 1 });
  // Whoever may not write them only reads.
  if (!port.me().can("settings", "create") || !port.me().can("settings", "update")) return settings ?? null;
  // Members pay in the currency of this row. Every price is typed under Adminium's own, so the first row takes that one.
  const row = settings ?? (await port.create("settings", { joining: "open", currency: port.currency() }));
  if (idOf(row["members_space_id"]) !== null) return row;
  const spaces = await port.rows("spaces");
  const open = { access: "all", door: "in" };
  if (spaces.length === 0) {
    await port.create("spaces", { ...open, name: words.hello, about: words.helloAbout, kind: "talk", position: 1 });
    await port.create("spaces", { ...open, name: words.talk, about: words.talkAbout, kind: "talk", position: 2 });
    await port.create("spaces", { ...open, name: words.news, about: words.newsAbout, kind: "announcements", post_door: "shut", position: 3 });
  }
  const members = spaces.find((s) => s["kind"] === "members") ?? (await port.create("spaces", { ...open, name: words.members, kind: "members", post_door: "shut", comment_door: "shut", position: 99 }));
  return port.update("settings", String(row["id"]), { members_space_id: members["id"] });
}
