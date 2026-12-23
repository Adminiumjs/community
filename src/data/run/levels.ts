/**
 * LEVELS AND PRICES as the team keeps them.
 *
 * Somebody who bought a level has a contract for what it was that day (`memberships.offer_id`). So a change is one of three:
 *
 *   `none`    nobody has it, or everybody only gains by it: it is saved
 *   `words`   the words or the price change: whoever has it keeps what they bought, the new one is for people who join from now on
 *   `rules`   a space goes, or a term gets harder. Adminium asks one level for all its members, so this would reach everybody
 *             at once: it is made as a new level beside the old one, or it is announced first and made on its day
 */
import type { MoneyPanel, TeamPort } from "../../staff/port.ts";
import { addDays, dayIn } from "../../i18n/format.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";
import { oneOf } from "../people/ask.ts";
import { countOf, IN } from "./crowd.ts";
import { BOUND } from "./who.ts";

export type Period = "day" | "week" | "month" | "year";
export interface LevelLine {
  id: string;
  name: string;
  about: string;
  price: number;
  period: Period;
  every: number;
  freeDays: number | null;
  joiningFee: number | null;
  /** The shortest time, in periods. */
  minimum: number | null;
  notice: number | null;
  endsAfter: number | null;
  breaks: { on: boolean; aYear: number | null; shortest: number | null; longest: number | null; notice: number | null; movesTerm: boolean };
  onShop: boolean;
  active: boolean;
  sort: number;
  offerId: string | null;
  /** The spaces its rows open. */
  spaces: string[];
  /** Who has a contract for it: it runs, waits for its first day, or takes a break. */
  members: { rowId: string; personId: string; /** The price in the offer they bought, and when another one starts for them. */ bought: number | null; movesAt: string | null }[];
}
export interface NoticeLine { id: string; title: string; body: string; from: string; leaveUntil: string | null; sentAt: string | null; worse: boolean; levels: string[]; /** Its day has come, and the level was not saved since. */ due: boolean }
export interface LevelsNow {
  levels: LevelLine[];
  /** Spaces a level can open, and the ones that are open to everybody anyway. */
  spaces: { id: string; name: string; access: string; open: boolean }[];
  notices: NoticeLine[];
  settings: Row;
  /** Let in, with no level that runs. */
  without: number;
}

export async function readLevels(port: TeamPort): Promise<LevelsNow> {
  const [levels, opens, spaces, memberships, asked, settings, notices, about, offers] = await Promise.all([
    port.rows("levels"), port.rows("level_spaces"), port.rows("spaces"),
    port.rows("memberships", { where: [{ column: "status", op: "in", value: BOUND }] }),
    port.ask({
      admitted: { table: "admissions", where: [oneOf("state", ["active", "paused"]), { column: "let_in_at", op: "not_null" }], count: true },
      held: { table: "memberships", where: [oneOf("status", BOUND), oneOf("person_id.standing", IN)], count: true },
    }),
    port.rows("settings", { most: 1 }),
    port.rows("change_notices", { where: [{ column: "state", op: "eq", value: "sent" }] }), port.rows("notice_levels"), port.rows("offer_copies"),
  ]);
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const lines = levels.map((l): LevelLine => {
    const id = String(l["id"]);
    return {
      id, name: str(l["name"]) ?? "", about: str(l["description"]) ?? "", price: num(l["price"]) ?? 0, period: (str(l["period"]) as Period | null) ?? "month", every: num(l["period_count"]) ?? 1,
      freeDays: num(l["trial_days"]), joiningFee: num(l["joining_fee"]), minimum: num(l["minimum_periods"]), notice: num(l["notice_months"]), endsAfter: num(l["max_periods"]),
      breaks: { on: yes(l["pause_on"]), aYear: num(l["pauses_a_year"]), shortest: num(l["pause_min_periods"]), longest: num(l["pause_max_periods"]), notice: num(l["pause_notice_days"]), movesTerm: yes(l["pause_moves_term"]) },
      onShop: yes(l["on_shop"]), active: yes(l["active"]), sort: num(l["sort"]) ?? 0, offerId: idOf(l["offer_id"]),
      spaces: opens.filter((o) => String(o["level_id"]) === id).map((o) => String(o["space_id"])),
      members: memberships.filter((m) => String(m["level_id"]) === id).map((m) => ({ rowId: String(m["id"]), personId: String(m["person_id"]), bought: num(offers.find((o) => String(o["id"]) === String(m["offer_id"]))?.["price"]), movesAt: str(m["price_moves_at"]) })),
    };
  });
  const holders = lines.flatMap((l) => l.members.map((m) => m.personId));
  /** Somebody may hold two levels and is one person all the same. */
  const twice = holders.length - new Set(holders).size;
  return {
    levels: lines.sort((a, b) => a.sort - b.sort || a.price - b.price),
    spaces: spaces.filter((s) => s["kind"] !== "members").sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)).map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "", access: str(s["access"]) ?? "invited", open: s["door"] === "in" })),
    notices: notices
      .map((n): NoticeLine => {
        const id = String(n["id"]);
        const from = String(n["effective_on"]).slice(0, 10);
        const of = about.filter((a) => String(a["notice_id"]) === id).map((a) => String(a["level_id"]));
        const savedSince = (level: string) => offers.some((o) => String(o["level_id"]) === level && dayIn(String(o["from_at"] ?? o["created_at"]), port.zone()) >= from);
        return { id, title: str(n["title"]) ?? "", body: str(n["body"]) ?? "", from, leaveUntil: str(n["leave_until"])?.slice(0, 10) ?? null, sentAt: str(n["sent_at"]), worse: yes(n["worse"]), levels: of, due: from <= today && of.some((l) => !savedSince(l)) };
      })
      .sort((a, b) => a.from.localeCompare(b.from)),
    settings: settings[0] ?? {},
    without: Math.max(0, countOf(asked["admitted"]) - countOf(asked["held"]) + twice),
  };
}

/** A level as it stands in the fields: numbers as they were typed. */
export interface LevelDraft {
  name: string;
  about: string;
  price: string;
  period: Period;
  every: string;
  freeDays: string;
  joiningFee: string;
  minimum: string;
  endsAfter: string;
  breaks: { on: boolean; aYear: string; shortest: string; longest: string; notice: string; movesTerm: boolean };
  spaces: string[];
  onShop: boolean;
}
const typed = (n: number | null) => (n === null ? "" : String(n));
const cash = (n: number | null) => (n === null || n === 0 ? "" : n.toFixed(2));
export const NEW_LEVEL: LevelDraft = { name: "", about: "", price: "", period: "month", every: "1", freeDays: "", joiningFee: "", minimum: "", endsAfter: "", breaks: { on: false, aYear: "2", shortest: "1", longest: "2", notice: "", movesTerm: false }, spaces: [], onShop: false };
/** What stands in the fields. `mark` is the decimal mark of whoever reads: `sumOf` takes either. */
export const levelDraftOf = (l: LevelLine, mark = "."): LevelDraft => ({
  name: l.name, about: l.about, price: cash(l.price).replace(".", mark), period: l.period, every: typed(l.every), freeDays: typed(l.freeDays), joiningFee: cash(l.joiningFee).replace(".", mark), minimum: typed(l.minimum), endsAfter: typed(l.endsAfter),
  breaks: { on: l.breaks.on, aYear: typed(l.breaks.aYear ?? 2), shortest: typed(l.breaks.shortest ?? 1), longest: typed(l.breaks.longest ?? 2), notice: typed(l.breaks.notice), movesTerm: l.breaks.movesTerm },
  spaces: l.spaces, onShop: l.onShop,
});

/** A sum as people type it: "19", "19.5", "19,50", "1.190,00", "€19". Null: not a sum. */
export function sumOf(text: string): number | null {
  const plain = text.replace(/[^\d.,]/g, "");
  if (!/\d/.test(plain) || /-/.test(text)) return null;
  const last = Math.max(plain.lastIndexOf(","), plain.lastIndexOf("."));
  const cents = last >= 0 && plain.length - last - 1 <= 2 ? plain.slice(last + 1) : null;
  const whole = (cents === null ? plain : plain.slice(0, last)).replace(/[.,]/g, "");
  return Number(`${whole === "" ? "0" : whole}.${cents === null || cents === "" ? "0" : cents}`);
}
const whole = (text: string): number | null => (text.trim() === "" ? null : Number(text));
const between = (text: string, min: number, max: number, empty = true): boolean => (text.trim() === "" ? empty : /^\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max);

export type LevelField = "name" | "price" | "every" | "freeDays" | "joiningFee" | "minimum" | "endsAfter" | "aYear" | "shortest" | "longest" | "breakNotice";
/** The fields that cannot be saved as they are. */
export function levelProblems(d: LevelDraft): LevelField[] {
  const out: LevelField[] = [];
  if (d.name.trim() === "") out.push("name");
  if ((sumOf(d.price) ?? 0) < 1) out.push("price");
  if (!between(d.every, 1, 12, false)) out.push("every");
  if (!between(d.freeDays, 0, 90)) out.push("freeDays");
  if (d.joiningFee.trim() !== "" && sumOf(d.joiningFee) === null) out.push("joiningFee");
  if (!between(d.minimum, 0, 60)) out.push("minimum");
  if (!between(d.endsAfter, 1, 120)) out.push("endsAfter");
  if (d.breaks.on) {
    if (!between(d.breaks.aYear, 1, 12, false)) out.push("aYear");
    if (!between(d.breaks.shortest, 1, 12)) out.push("shortest");
    if (!between(d.breaks.longest, 1, 12, false) || Number(d.breaks.longest) < Number(d.breaks.shortest || 1)) out.push("longest");
    if (!between(d.breaks.notice, 0, 90)) out.push("breakNotice");
  }
  return out;
}
const none = (n: number | null): number | null => (n === 0 ? null : n);
export const levelValues = (d: LevelDraft): Row => ({
  name: d.name.trim(), description: d.about.trim() === "" ? null : d.about.trim(), price: (sumOf(d.price) ?? 0).toFixed(2), period: d.period, period_count: Number(d.every),
  trial_days: none(whole(d.freeDays)), joining_fee: none(sumOf(d.joiningFee))?.toFixed(2) ?? null, minimum_periods: none(whole(d.minimum)), max_periods: none(whole(d.endsAfter)),
  // A year that was renewed can be left with a month's notice.
  notice_months: d.period === "year" ? 1 : null,
  pause_on: d.breaks.on, pauses_a_year: d.breaks.on ? Number(d.breaks.aYear) : null, pause_min_periods: d.breaks.on ? none(whole(d.breaks.shortest)) : null, pause_max_periods: d.breaks.on ? Number(d.breaks.longest) : null,
  pause_notice_days: d.breaks.on ? whole(d.breaks.notice) : null, pause_moves_term: d.breaks.on && d.breaks.movesTerm,
});

export interface Change {
  kind: "none" | "words" | "rules";
  words: boolean;
  /** The new price where it is another one. */
  price: { from: number; to: number } | null;
  loses: string[];
  gains: string[];
  /** A term that got harder for whoever has the level. */
  terms: boolean;
  /** Anything at all is different. */
  any: boolean;
}
/** What a draft changes, and for whom. */
export function changeOf(l: LevelLine, d: LevelDraft): Change {
  const was = levelValues(levelDraftOf(l));
  const is = levelValues(d);
  const to = sumOf(d.price) ?? 0;
  const loses = l.spaces.filter((s) => !d.spaces.includes(s));
  const gains = d.spaces.filter((s) => !l.spaces.includes(s));
  const n = (v: unknown) => num(v) ?? 0;
  const breaksShrink = l.breaks.on && (!d.breaks.on || n(is["pauses_a_year"]) < n(was["pauses_a_year"]) || n(is["pause_max_periods"]) < n(was["pause_max_periods"]) || n(is["pause_min_periods"]) > n(was["pause_min_periods"]) || n(is["pause_notice_days"]) > n(was["pause_notice_days"]) || (d.breaks.movesTerm && !l.breaks.movesTerm));
  const terms = l.period !== d.period || l.every !== Number(d.every) || n(is["minimum_periods"]) > n(was["minimum_periods"]) || was["max_periods"] !== is["max_periods"] || breaksShrink;
  const words = was["name"] !== is["name"] || was["description"] !== is["description"];
  const price = Math.round(l.price * 100) === Math.round(to * 100) ? null : { from: l.price, to };
  const any = Object.keys(is).some((k) => String(was[k] ?? "") !== String(is[k] ?? "")) || loses.length > 0 || gains.length > 0 || l.onShop !== d.onShop;
  const kind = l.members.length === 0 ? "none" : loses.length > 0 || terms ? "rules" : words || price !== null ? "words" : "none";
  return { kind, words, price, loses, gains, terms, any };
}

const opensText = (now: LevelsNow, d: LevelDraft): string | null => now.spaces.filter((s) => s.access === "all" || d.spaces.includes(s.id)).map((s) => s.name).join(", ").slice(0, 1000) || null;
/** The offer as it stands from this moment: whoever buys the level keeps this copy. */
const copyOffer = async (port: TeamPort, now: LevelsNow, id: string, d: LevelDraft): Promise<string> => {
  const v = levelValues(d);
  const made = await port.create("offer_copies", { level_id: id, name: v["name"], text: v["description"], price: v["price"], period: v["period"], minimum: v["minimum_periods"], opens: opensText(now, d) });
  return String(made["id"]);
};
/** A new level: made off the shop, given its spaces and its offer, and put on sale last. */
export async function makeLevel(port: TeamPort, now: LevelsNow, d: LevelDraft): Promise<string> {
  const sort = Math.max(0, ...now.levels.map((l) => l.sort)) + 1;
  const id = String((await port.create("levels", { ...levelValues(d), on_shop: false, active: true, sort }))["id"]);
  for (const space of d.spaces) await port.create("level_spaces", { level_id: id, space_id: space });
  await port.update("levels", id, { offer_id: await copyOffer(port, now, id, d), on_shop: d.onShop });
  return id;
}
/** Saves the level as it is in the fields. What it opens more comes first, what it opens no longer last. */
export async function saveLevel(port: TeamPort, now: LevelsNow, l: LevelLine, d: LevelDraft): Promise<void> {
  const { loses, gains } = changeOf(l, d);
  for (const space of gains) await port.create("level_spaces", { level_id: l.id, space_id: space });
  await port.update("levels", l.id, { ...levelValues(d), offer_id: await copyOffer(port, now, l.id, d), on_shop: d.onShop });
  if (loses.length > 0) for (const row of await port.rows("level_spaces", { where: [{ column: "level_id", op: "eq", value: l.id }] })) if (loses.includes(String(row["space_id"]))) await port.remove("level_spaces", String(row["id"]));
}
/** For new people only: the changed level stands beside the old one, which goes off the shop and stays as it is for its members. */
export async function forkLevel(port: TeamPort, now: LevelsNow, l: LevelLine, d: LevelDraft): Promise<string> {
  const id = await makeLevel(port, now, { ...d, onShop: false });
  await port.update("levels", l.id, { on_shop: false });
  await port.update("levels", id, { on_shop: d.onShop, sort: l.sort });
  return id;
}
/** Off the shop: nobody can buy it, whoever has it keeps it. `end`: nobody has it, so it goes out of the team's sight as well. */
export const takeOff = async (port: TeamPort, id: string, end = false): Promise<void> => void (await port.update("levels", id, { on_shop: false, ...(end ? { active: false } : {}) }));
/** By the month and by the year it is one level to look at, and two rows: the same name, the same spaces, another price. */
export const yearOf = (levels: readonly LevelLine[], l: LevelLine): LevelLine | null => (l.period === "month" ? (levels.find((x) => x.period === "year" && x.name === l.name && x.active) ?? null) : null);
/** The columns of the page: a year stands in the column of its month. */
export const columnsOf = (levels: readonly LevelLine[]): { line: LevelLine; year: LevelLine | null }[] => {
  const live = levels.filter((l) => l.active && (l.onShop || l.members.length > 0 || !levels.some((x) => x !== l && x.active && x.onShop && x.name === l.name)));
  const years = new Set(live.map((l) => yearOf(live, l)?.id));
  return live.filter((l) => !years.has(l.id)).map((line) => ({ line, year: yearOf(live, line) }));
};
export const yearDraft = (month: LevelDraft, price: string): LevelDraft => ({ ...month, period: "year", every: "1", price, freeDays: "", minimum: "1", joiningFee: "", endsAfter: "", breaks: { ...month.breaks, on: false } });
export const bringBack = async (port: TeamPort, id: string): Promise<void> => void (await port.update("levels", id, { active: true }));

/** Days between a notice and its change. */
export const NOTICE_DAYS = 30;
export const firstNoticeDay = (port: TeamPort): string => addDays(dayIn(new Date(port.now()).toISOString(), port.zone()), NOTICE_DAYS);
export interface NoticeDraft { title: string; body: string; from: string; worse: boolean; levels: string[] }
/** Written, tied to its levels and sent: in that order, because sending it is what writes to everybody on them. */
export async function sendNotice(port: TeamPort, d: NoticeDraft): Promise<string> {
  const id = String((await port.create("change_notices", { title: d.title.trim(), body: d.body.trim(), worse: d.worse, effective_on: d.from }))["id"]);
  for (const level of d.levels) await port.create("notice_levels", { notice_id: id, level_id: level });
  await port.update("change_notices", id, { state: "sent" });
  return id;
}
/** Whether a change for the worse was announced to this level's people, and its day has come. */
export const mayDoNow = (now: LevelsNow, levelId: string): boolean => now.notices.some((n) => n.due && n.worse && n.levels.includes(levelId));

/**
 * What can be done about the price of the people who are on a level already:
 *
 *   `ask`     each is asked by e-mail and pays the old price until they say yes
 *   `move`    each is told by e-mail, and pays the new price from a day at least thirty days away
 *   `switch`  the community is in Germany and Adminium does not wait for a yes: that is switched on first, or a dearer price would
 *             move without one
 *   `none`    nobody is left to ask
 */
export type PriceStep = "ask" | "move" | "switch" | "none";
export interface PriceNow { step: PriceStep; ids: string[]; /** Asked, and has not answered. */ open: number; agreed: number }
export async function priceStep(port: TeamPort, l: LevelLine, settings: Row): Promise<PriceNow> {
  // Who bought it at this price, or has its day for it already, is not asked again.
  const others = l.members.filter((m) => m.movesAt === null && (m.bought === null || Math.round(m.bought * 100) !== Math.round(l.price * 100)));
  const panels = (await Promise.all(others.map((m) => port.money(m.rowId)))).filter((p): p is MoneyPanel => p !== null);
  const same = (p: MoneyPanel) => p.priceOffer !== null && Math.round(p.priceOffer.amount * 100) === Math.round(l.price * 100);
  const count = { open: panels.filter((p) => same(p) && !p.priceOffer!.accepted).length, agreed: panels.filter((p) => same(p) && p.priceOffer!.accepted).length };
  const left = panels.filter((p) => p.actions.includes("move-price") && !same(p));
  const ids = left.map((p) => p.id);
  if (ids.length === 0) return { step: "none", ids, ...count };
  const consent = left.every((p) => p.priceConsent);
  const german = str(settings["country"])?.toUpperCase() === "DE" || settings["legal_profile"] === "de";
  return { step: consent ? "ask" : german ? "switch" : "move", ids, ...count };
}
/** One after the other. Who pays this price already is no failure; whoever could not be reached is counted, not passed over. */
export async function movePrices(port: TeamPort, ids: readonly string[]): Promise<{ asked: number; moved: number; same: number; failed: number }> {
  const out = { asked: 0, moved: 0, same: 0, failed: 0 };
  for (const id of ids) {
    try {
      out[(await port.act(id, { action: "move-price" })).offered ? "asked" : "moved"] += 1;
    } catch (error) {
      const { code, details } = error as { code?: string; details?: { reason?: string } };
      out[code === "SAME_PLAN" || details?.reason === "same-plan" ? "same" : "failed"] += 1;
    }
  }
  return out;
}
