/** The community itself, who is signed in, and what this person may do in a space: read once, and used by every page. */
import { zoneOr } from "../../i18n/format.ts";
import type { MemberPort } from "./port.ts";
import { idOf, num, str, yes, type Row } from "./rows.ts";

export interface Community {
  name: string;
  tagline: string | null;
  about: string | null;
  logo: string | null;
  cover: string | null;
  accent: string | null;
  look: string;
  email: string | null;
  phone: string | null;
  seller: { name: string | null; address: string | null; country: string | null };
  vatRate: number;
  currency: string;
  joining: "open" | "approval" | "invitation";
  freeJoining: boolean;
  showLikes: boolean;
  editHours: number;
  weekly: boolean;
  /** Where courts and the police write to; shown in the legal notice. */
  authorities: string | null;
}
export function communityOf(port: MemberPort, row: Row): Community {
  const joining = str(row["joining"]);
  return {
    name: str(row["name"]) ?? "",
    tagline: str(row["tagline"]),
    about: str(row["about"]),
    logo: port.picture("settings", row, "logo"),
    cover: port.picture("settings", row, "cover"),
    accent: str(row["accent"]),
    look: str(row["look"]) ?? "sketchbook",
    email: str(row["email"]),
    phone: str(row["phone"]),
    seller: { name: str(row["legal_name"]), address: str(row["address"]), country: str(row["country"]) },
    vatRate: num(row["vat_rate"]) ?? 0,
    currency: str(row["currency"]) ?? port.currency,
    joining: joining === "approval" || joining === "invitation" ? joining : "open",
    freeJoining: yes(row["free_joining"]),
    showLikes: yes(row["show_likes"]),
    editHours: num(row["edit_hours"]) ?? 0,
    weekly: yes(row["weekly_on"]),
    authorities: str(row["contact_reports"]),
  };
}

export type Standing = "new" | "applied" | "active" | "paused" | "refused" | "banned" | "left";
export interface Me {
  id: string;
  name: string | null;
  email: string | null;
  language: string | null;
  timeZone: string | null;
  adult: boolean;
  /** `new`: has an account and has not asked to join. */
  standing: Standing;
  admissionId: string | null;
  /** Paused by the team until this day. */
  pausedUntil: string | null;
  /** When they were here before this visit: what is newer is new. */
  seenBefore: string | null;
  /** Their own name card, once they made one. */
  card: { id: string; name: string; picture: string | null } | null;
}
const STANDINGS: readonly Standing[] = ["applied", "active", "paused", "refused", "banned", "left"];

/** Null also when the sign-in this page held turns out to be over. */
export const readMe = (port: MemberPort): Promise<Me | null> =>
  readPerson(port).catch((error: unknown) => {
    if (port.signedIn()) throw error;
    return null;
  });
async function readPerson(port: MemberPort): Promise<Me | null> {
  if (!port.signedIn()) return null;
  const [person] = (await port.page("people", { limit: 1 })).rows;
  if (person === undefined) return null;
  const [[admission], [card]] = await Promise.all([port.page("my_admission", { limit: 1 }).then((p) => p.rows), port.page("my_card", { limit: 1 }).then((p) => p.rows)]);
  return {
    id: String(person["id"]),
    name: str(person["name"]),
    email: str(person["email"]),
    language: str(person["language"]),
    timeZone: zoneOr(str(person["time_zone"])),
    adult: yes(person["adult"]),
    // An admission carries the moment they were let in only once Adminium stamped it: without it nothing opens.
    standing: STANDINGS.find((s) => s === admission?.["state"]) ?? "new",
    admissionId: idOf(admission?.["id"]),
    pausedUntil: str(admission?.["paused_until"]),
    seenBefore: str(person["seen_before"]),
    card: card === undefined ? null : { id: String(card["id"]), name: str(card["name"]) ?? "", picture: str(card["picture"]) },
  };
}
/** In: reads what their spaces hold. Only `active` writes. */
export const isIn = (me: Me | null): boolean => me?.standing === "active" || me?.standing === "paused";

export type SpaceKind = "talk" | "questions" | "announcements" | "library" | "events";
export interface Space {
  id: string;
  name: string;
  about: string | null;
  kind: string;
  access: "all" | "levels" | "invited";
  picture: string | null;
  accent: string | null;
  /** May this person start a post here, and answer in it? Adminium asks again when they do. */
  mayPost: boolean;
  mayAnswer: boolean;
  /** Not theirs: only its name is known, and the levels it is part of. */
  lacks: { levels: { id: string; name: string }[] } | null;
}

/**
 * The spaces of this person, and after them the names of those a level would open. `inside` holds only what the gate let
 * through; a space that is in the list of names and not in `inside` is one they lack.
 */
export async function readSpaces(port: MemberPort, me: Me | null): Promise<Space[]> {
  if (!isIn(me)) return [];
  const [inside, names, opens, levels] = await Promise.all([port.all("inside"), port.all("level_space_names"), port.all("level_spaces"), port.all("levels")]);
  const writes = me!.standing === "active";
  const theirs = inside.map((r): Space => ({
    id: String(r["id"]), name: str(r["name"]) ?? "", about: str(r["about"]), kind: str(r["kind"]) ?? "talk", access: r["access"] === "levels" || r["access"] === "invited" ? r["access"] : "all", picture: str(r["picture"]), accent: str(r["accent"]),
    mayPost: writes && r["post_door"] === "in", mayAnswer: writes && r["comment_door"] === "in", lacks: null,
  }));
  const held = new Set(theirs.map((s) => s.id));
  const nameOf = new Map(levels.map((l) => [String(l["id"]), str(l["name"]) ?? ""]));
  const lacked = names.filter((r) => !held.has(String(r["id"]))).map((r): Space => ({
    id: String(r["id"]), name: str(r["name"]) ?? "", about: str(r["about"]), kind: str(r["kind"]) ?? "talk", access: "levels", picture: null, accent: null, mayPost: false, mayAnswer: false,
    lacks: { levels: opens.filter((o) => idOf(o["space_id"]) === String(r["id"])).map((o) => String(o["level_id"])).filter((id) => nameOf.has(id)).map((id) => ({ id, name: nameOf.get(id)! })) },
  }));
  return [...theirs, ...lacked];
}
