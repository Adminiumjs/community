/**
 * The first set-up. Nothing remembers a step: each is done when what it makes is there, so a step done somewhere else is done
 * here too, and one that was left out can be taken up at any time.
 */
import type { Answer, Question, Reach, Readiness, TeamPort } from "../../staff/port.ts";
import { dayIn } from "../../i18n/format.ts";
import { eq, oneOf } from "../people/ask.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { CARDS, countOf, IN, namer, rowsOf } from "./crowd.ts";

export interface Card { id: string; userId: string | null; /** Their own account as a member. */ personId: string | null; name: string; about: string; picture: string | null; active: boolean }
export const cardOf = (r: Row): Card => ({ id: String(r["id"]), userId: idOf(r["user_id"]), personId: idOf(r["person_id"]), name: str(r["name"]) ?? "", about: str(r["about"]) ?? "", picture: filesOf(r["picture"])[0]?.id ?? null, active: yes(r["active"]) });
export interface Written { id: string; title: string; body: string; picture: string | null; spaceId: string }
export interface Invitation { id: string; label: string; code: string; levelId: string | null; most: number | null; used: number; endsOn: string | null; /** Works today. */ works: boolean; over: boolean }
/** What has to be there before the first member comes, in the order it is done. */
export const STEPS = ["reach", "who", "welcome", "question", "law", "invite"] as const;
export type StepKey = (typeof STEPS)[number];
export interface StartNow {
  settings: Row;
  card: Card | null;
  welcome: Written | null;
  question: Written | null;
  /** The newest invitation, whether it works or not. */
  invitation: Invitation | null;
  spaces: { id: string; name: string; about: string; kind: string; access: string; open: boolean; team: boolean }[];
  levels: number;
  onSale: number;
  event: boolean;
  /** Null: this person may not know. */
  reach: Reach | null;
  ready: Readiness | null;
  /** How many are in, and the first ten of them, with whether they wrote yet. */
  members: number;
  people: { id: string; name: string | null; wrote: "answer" | "post" | null }[];
  done: Record<StepKey, boolean>;
}
/** Somebody outside can open the pages, get the mail they sign in with, and come back by its link. */
export const reachable = (r: Reach | null): r is Reach & { address: string } => r !== null && r.open && r.address !== null && r.mails;
/** What the law asks of a community that sells nothing: who runs it, and what is kept of people. The others are about selling. */
export const LAW_FIRST = ["legal_notice", "privacy"];
export const published = (r: Readiness | null, kinds: readonly string[]): boolean => r !== null && kinds.every((k) => r.legal.some((l) => l.kind === k && l.published));

export const invitationOf = (r: Row, today: string): Invitation => {
  const endsOn = str(r["ends_on"])?.slice(0, 10) ?? null;
  const over = r["state"] === "over";
  return { id: String(r["id"]), label: str(r["label"]) ?? "", code: str(r["code"]) ?? "", levelId: idOf(r["level_id"]), most: num(r["uses_most"]), used: num(r["used"]) ?? 0, endsOn, over, works: num(r["open"]) === 1 && (endsOn === null || endsOn >= today) };
};
const written = (r: Row): Written => ({ id: String(r["id"]), title: str(r["title"]) ?? "", body: str(r["body"]) ?? "", picture: filesOf(r["pictures"])[0]?.id ?? null, spaceId: String(r["space_id"]) });
/** The card that stands beside what this person writes. Without a person's number (never on a live install) the first one. */
export const myCard = async (port: TeamPort): Promise<Card | null> => mine(port, await port.rows("team"));
export const mine = (port: TeamPort, team: readonly Row[]): Card | null => team.map(cardOf).find((c) => c.userId !== null && c.userId === port.me().id) ?? null;

const TEN = 10;
/** Everything the start list looks at in the community itself, asked together with whatever else the page asks. */
export const START = {
  settings: { table: "settings", most: 1 },
  team: { table: "team" },
  spaces: { table: "spaces" },
  // As the members' first visit finds them: the pinned word of the team, and the first thing it asked where people may answer.
  pinned: { table: "posts", where: [eq("state", "shown"), eq("by_team", true), { column: "pinned_at", op: "not_null" }], order: "created_at.asc,id.asc", most: 50 },
  titled: { table: "posts", where: [eq("state", "shown"), eq("by_team", true), { column: "title", op: "not_null" }], order: "created_at.asc,id.asc", most: 100 },
  invitations: { table: "invitations", order: "id.desc" },
  levels: { table: "levels", where: [eq("active", true)], count: true },
  onSale: { table: "levels", where: [eq("active", true), eq("on_shop", true)], count: true },
  event: { table: "events", where: [oneOf("state", ["published", "over"])], count: true },
  members: { table: "people", where: [oneOf("standing", IN)], count: true },
  first: { table: "people", where: [oneOf("standing", IN)], order: "id.asc", most: TEN },
} satisfies Record<string, Question>;

export function startOf(port: TeamPort, a: Record<keyof typeof START, Answer>, reach: Reach | null, ready: Readiness | null, cards: readonly Row[] = []): StartNow {
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const settings = rowsOf(a.settings)[0] ?? {};
  const card = mine(port, rowsOf(a.team));
  const lines = rowsOf(a.spaces).filter((s) => s["kind"] !== "members").sort((x, y) => (num(x["position"]) ?? 0) - (num(y["position"]) ?? 0)).map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "", about: str(s["about"]) ?? "", kind: str(s["kind"]) ?? "talk", access: str(s["access"]) ?? "invited", open: s["door"] === "in", team: s["post_door"] !== "in" }));
  const kindOf = (p: Row) => lines.find((s) => s.id === String(p["space_id"]))?.kind;
  const welcome = rowsOf(a.pinned).find((p) => kindOf(p) === "announcements");
  const question = rowsOf(a.titled).find((p) => ["talk", "questions"].includes(kindOf(p) ?? ""));
  const invitation = rowsOf(a.invitations).map((r) => invitationOf(r, today)).sort((x, y) => Number(y.works) - Number(x.works) || Number(y.id) - Number(x.id))[0] ?? null;
  const first = rowsOf(a.first);
  const nameOf = namer(first, cards);
  const members = countOf(a.members);
  return {
    settings, card, spaces: lines, invitation, reach, ready, members,
    welcome: welcome === undefined ? null : written(welcome), question: question === undefined ? null : written(question),
    levels: countOf(a.levels), onSale: countOf(a.onSale), event: countOf(a.event) > 0,
    people: first.map((p) => ({ id: String(p["id"]), name: nameOf(p["id"]), wrote: (num(p["answers_made"]) ?? 0) > 0 ? "answer" : (num(p["posts_made"]) ?? 0) > 0 ? "post" : null })),
    done: {
      reach: reachable(reach), who: card !== null && card.name !== "" && str(settings["name"]) !== null, welcome: welcome !== undefined, question: question !== undefined,
      law: published(ready, LAW_FIRST), invite: (invitation !== null && invitation.used > 0) || members > 0,
    },
  };
}
export async function readStart(port: TeamPort): Promise<StartNow> {
  const [a, reach, ready] = await Promise.all([port.ask(START), port.reach(), port.readiness()]);
  const ids = rowsOf(a.first).map((p) => p["id"]);
  return startOf(port, a, reach, ready, ids.length === 0 ? [] : rowsOf((await port.ask({ cards: CARDS(ids) })).cards));
}
export const tonightLeft = (s: StartNow): number => STEPS.filter((k) => !s.done[k]).length;

export interface WhoDraft { community: string; name: string; about: string; /** undefined leaves it, null takes it away. */ picture?: string | null }
/** The community's name and the card of whoever sets it up. */
export async function saveWho(port: TeamPort, now: Pick<StartNow, "settings" | "card">, d: WhoDraft): Promise<void> {
  if (d.community.trim() !== (str(now.settings["name"]) ?? "")) await port.update("settings", String(now.settings["id"]), { name: d.community.trim() });
  await saveCard(port, now.card, d);
}
export async function saveCard(port: TeamPort, card: Card | null, d: Omit<WhoDraft, "community">, /** Whose card it is. Left out: a new one is mine, and one that is there stays with whoever has it. */ userId?: string | null, /** Their account as a member. Left out: as it is. */ personId?: string | null): Promise<void> {
  const values = { ...(personId === undefined ? {} : { person_id: personId }), ...(card !== null && userId !== undefined ? { user_id: userId } : {}), name: d.name.trim(), about: d.about.trim() === "" ? null : d.about.trim(), ...(d.picture === undefined ? {} : { picture: d.picture }) };
  if (card !== null) await port.update("team", card.id, values);
  else await port.create("team", { ...values, user_id: userId === undefined ? port.me().id : userId, active: true });
}

/** The card the team's words stand under: a post without one would come from nobody. Made from the person's own name when it is missing. */
export async function cardToWrite(port: TeamPort): Promise<string | null> {
  const card = await myCard(port);
  if (card !== null) return card.id;
  if (!port.me().can("team", "create")) return null;
  const { id, name, email } = port.me();
  return String((await port.create("team", { user_id: id, name: (name.trim() === "" ? email.split("@")[0]! : name).slice(0, 80), active: true }))["id"]);
}
export interface Words { newsName: string; talkName: string }
const place = async (port: TeamPort, now: StartNow, kinds: string[], make: Row): Promise<string> => {
  const fit = now.spaces.filter((s) => kinds.includes(s.kind) && s.open);
  const found = fit.find((s) => s.access === "all") ?? fit[0];
  return found?.id ?? String((await port.create("spaces", { access: "all", door: "in", position: now.spaces.length + 1, ...make }))["id"]);
};
/** The word every member reads first: pinned, where only the team writes. */
export async function saveWelcome(port: TeamPort, now: StartNow, d: { title: string; body: string; pictures?: string[] }, words: Words): Promise<void> {
  const values = { title: d.title.trim() === "" ? null : d.title.trim(), body: d.body.trim(), ...(d.pictures === undefined ? {} : { pictures: d.pictures }) };
  if (now.welcome !== null) return void (await port.update("posts", now.welcome.id, values));
  const space = await place(port, now, ["announcements"], { name: words.newsName, kind: "announcements", post_door: "shut", comment_door: "in" });
  await port.create("posts", { ...values, space_id: space, kind: "post", by_team: true, team_id: await cardToWrite(port), pinned_at: new Date(port.now()).toISOString() });
}
/** The first thing the team asks, where everybody may answer. */
export async function saveQuestion(port: TeamPort, now: StartNow, d: { title: string; body: string }, words: Words): Promise<void> {
  const values = { title: d.title.trim(), body: d.body.trim() === "" ? null : d.body.trim() };
  if (now.question !== null) return void (await port.update("posts", now.question.id, values));
  const space = await place(port, now, ["talk", "questions"], { name: words.talkName, kind: "talk", post_door: "in", comment_door: "in" });
  await port.create("posts", { ...values, space_id: space, kind: "question", by_team: true, team_id: await cardToWrite(port) });
}

export interface InvitationDraft { label: string; levelId: string | null; most: string; endsOn: string }
export const makeInvitation = async (port: TeamPort, d: InvitationDraft): Promise<Row> =>
  port.create("invitations", { label: d.label.trim(), level_id: d.levelId, uses_most: d.most.trim() === "" ? null : Number(d.most), ends_on: d.endsOn === "" ? null : d.endsOn });
export const endInvitation = async (port: TeamPort, id: string, over = true): Promise<void> => void (await port.update("invitations", id, { state: over ? "over" : "active" }));
/** A page of the members' side, on the same server, whatever page of the team's side is on show. */
export const memberAddress = (path: string, teamToday: string, origin: string): string => new URL(teamToday.replace(/(staff\/)?today$/, (_, staff: string | undefined) => `${staff === undefined ? "" : "customer/"}${path}`), origin).href;
/**
 * The link somebody comes in by. On Adminium's own address it stands on the public one, not on the one the team happens to use
 * at home; an address of the app's own is the public one already.
 */
export const inviteAddress = (code: string, teamToday: string, origin: string, reach: Reach & { address: string }): string => memberAddress(`join/${code}`, teamToday, teamToday.includes("/apps/") ? new URL(reach.address).origin : origin);
