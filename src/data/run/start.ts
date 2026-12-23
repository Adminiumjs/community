/**
 * The first set-up. Nothing remembers a step: each is done when what it makes is there, so a step done somewhere else is done
 * here too, and one that was left out can be taken up at any time.
 */
import type { TeamPort } from "../../staff/port.ts";
import { dayIn } from "../../i18n/format.ts";
import { filesOf, idOf, num, str, yes, type Row } from "../core/rows.ts";
import { readPeople, type Someone } from "./who.ts";

export interface Card { id: string; userId: string | null; /** Their own account as a member. */ personId: string | null; name: string; about: string; picture: string | null; active: boolean }
export const cardOf = (r: Row): Card => ({ id: String(r["id"]), userId: idOf(r["user_id"]), personId: idOf(r["person_id"]), name: str(r["name"]) ?? "", about: str(r["about"]) ?? "", picture: filesOf(r["picture"])[0]?.id ?? null, active: yes(r["active"]) });
export interface Written { id: string; title: string; body: string; picture: string | null; spaceId: string }
export interface Invitation { id: string; label: string; code: string; levelId: string | null; most: number | null; used: number; endsOn: string | null; /** Works today. */ works: boolean; over: boolean }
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
  /** Who is in, and whether they wrote yet. */
  people: (Someone & { wrote: "answer" | "post" | null })[];
  done: { who: boolean; welcome: boolean; question: boolean; invite: boolean };
}

export const invitationOf = (r: Row, today: string): Invitation => {
  const endsOn = str(r["ends_on"])?.slice(0, 10) ?? null;
  const over = r["state"] === "over";
  return { id: String(r["id"]), label: str(r["label"]) ?? "", code: str(r["code"]) ?? "", levelId: idOf(r["level_id"]), most: num(r["uses_most"]), used: num(r["used"]) ?? 0, endsOn, over, works: num(r["open"]) === 1 && (endsOn === null || endsOn >= today) };
};
const written = (r: Row): Written => ({ id: String(r["id"]), title: str(r["title"]) ?? "", body: str(r["body"]) ?? "", picture: filesOf(r["pictures"])[0]?.id ?? null, spaceId: String(r["space_id"]) });
/** The card that stands beside what this person writes. Without a person's number (never on a live install) the first one. */
export async function myCard(port: TeamPort): Promise<Card | null> {
  const cards = (await port.rows("team")).map(cardOf);
  return cards.find((c) => c.userId !== null && c.userId === port.me().id) ?? null;
}

export async function readStart(port: TeamPort): Promise<StartNow> {
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const [settings, card, spaces, posts, invitations, levels, events, people, answers] = await Promise.all([
    port.rows("settings", { most: 1 }), myCard(port), port.rows("spaces"),
    port.rows("posts", { where: [{ column: "state", op: "eq", value: "shown" }], order: "created_at.asc", most: 400 }),
    port.rows("invitations"), port.rows("levels"),
    port.rows("events", { where: [{ column: "state", op: "in", value: ["published", "over"] }], most: 1 }),
    readPeople(port),
    port.rows("comments", { where: [{ column: "state", op: "eq", value: "shown" }], order: "created_at.asc", most: 400 }),
  ]);
  const lines = spaces.filter((s) => s["kind"] !== "members").sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)).map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "", about: str(s["about"]) ?? "", kind: str(s["kind"]) ?? "talk", access: str(s["access"]) ?? "invited", open: s["door"] === "in", team: s["post_door"] !== "in" }));
  const byTeam = posts.filter((p) => yes(p["by_team"]));
  const kindOf = (p: Row) => lines.find((s) => s.id === String(p["space_id"]))?.kind;
  // As the members' first visit finds them: the pinned word of the team, and the first thing it asked where people may answer.
  const welcome = byTeam.find((p) => str(p["pinned_at"]) !== null && kindOf(p) === "announcements");
  const question = byTeam.find((p) => str(p["title"]) !== null && ["talk", "questions"].includes(kindOf(p) ?? ""));
  const invitation = invitations.map((r) => invitationOf(r, today)).sort((a, b) => Number(b.works) - Number(a.works) || Number(b.id) - Number(a.id))[0] ?? null;
  return {
    settings: settings[0] ?? {}, card, spaces: lines, invitation,
    welcome: welcome === undefined ? null : written(welcome), question: question === undefined ? null : written(question),
    levels: levels.filter((l) => yes(l["active"])).length, onSale: levels.filter((l) => yes(l["active"]) && yes(l["on_shop"])).length, event: events.length > 0,
    people: people.map((p) => ({ ...p, wrote: answers.some((c) => String(c["person_id"]) === p.id) ? "answer" : posts.some((c) => String(c["person_id"]) === p.id) ? "post" : null })),
    done: { who: card !== null && card.name !== "" && str(settings[0]?.["name"]) !== null, welcome: welcome !== undefined, question: question !== undefined, invite: (invitation !== null && invitation.used > 0) || people.length > 0 },
  };
}
export const tonightLeft = (s: StartNow): number => Object.values(s.done).filter((d) => !d).length;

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
export const inviteAddress = (code: string, teamToday: string, origin: string): string => memberAddress(`join/${code}`, teamToday, origin);
