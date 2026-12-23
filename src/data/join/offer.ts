/** What the community sells and gives for free, as a visitor may see it: levels, what each opens, the next open evening, the team. */
import type { LegalShelf, MemberPort } from "../core/port.ts";
import { idOf, num, str, yes, type Row } from "../core/rows.ts";

export type Period = "day" | "week" | "month" | "year";
export interface SpaceLine { id: string; name: string; about: string | null; kind: string; free: boolean; picture: string | null }
export interface Level {
  id: string;
  name: string;
  about: string | null;
  price: number;
  period: Period;
  /** Every so many periods. */
  every: number;
  trialDays: number;
  joiningFee: number;
  /** The shortest time, in periods; 0 for none. */
  minimum: number;
  /** What the shortest time costs in all, where there is one. */
  minimumTotal: number | null;
  /** How long after a cancel it runs on once the first term is over; 0: to the end of what is paid. */
  noticeMonths: number;
  /** It ends by itself after so many periods; 0: it runs until somebody cancels. */
  endsAfter: number;
  /** The spaces it opens beside the free ones, as far as a visitor may know of them. */
  opens: SpaceLine[];
  /** It opens a space at all, shown to visitors or not. */
  opensAny: boolean;
}
/** How paying works here now: charged by a payment service, by a pay link each time, a free trial without a card, or not at all. */
export type Way = "provider" | "link" | "trial";
export interface Shop {
  levels: Level[];
  free: SpaceLine[];
  /** Every space a visitor may know of, in the community's order. */
  spaces: SpaceLine[];
  way: Way | null;
  /** The terms and the text on withdrawing are both there to read: nothing is sold without them. */
  texts: boolean;
  /** Whether Adminium asks the British rules of a sale made today. */
  ukRules: boolean;
}

const PERIODS: readonly Period[] = ["day", "week", "month", "year"];
const spaceOf = (port: MemberPort, r: Row): SpaceLine => ({ id: String(r["id"]), name: str(r["name"]) ?? "", about: str(r["about"]), kind: str(r["kind"]) ?? "talk", free: r["access"] === "all", picture: port.picture("shop_spaces", r, "picture") });

export function levelOf(r: Row, opens: SpaceLine[] = [], opensAny = opens.length > 0): Level {
  const period = PERIODS.find((p) => p === r["period"]) ?? "month";
  const minimum = num(r["minimum_periods"]) ?? 0;
  return {
    id: String(r["id"]), name: str(r["name"]) ?? "", about: str(r["description"]), price: num(r["price"]) ?? 0, period, every: num(r["period_count"]) ?? 1, trialDays: num(r["trial_days"]) ?? 0, joiningFee: num(r["joining_fee"]) ?? 0,
    minimum, minimumTotal: minimum > 0 ? num(r["minimum_total"]) : null, noticeMonths: num(r["notice_months"]) ?? 0, endsAfter: num(r["max_periods"]) ?? 0, opens, opensAny,
  };
}
/** Whoever buys must be able to read, before they do, what they agree to and how to change their mind. */
export const canSellBy = (shelf: LegalShelf): boolean => shelf.version !== null && shelf.texts.terms !== undefined && shelf.texts.withdrawal_info !== undefined;
/** Why a level that is shown can't be ordered now: `texts`, `empty` (it opens nothing) and `away` (nobody takes a payment). */
export type NoOrder = "texts" | "empty" | "away";
export const noOrder = (shop: Pick<Shop, "texts" | "way">, level: Pick<Level, "opensAny">): NoOrder | null => (!shop.texts ? "texts" : !level.opensAny ? "empty" : shop.way === null ? "away" : null);
export const wayOf = (ways: { provider: boolean; link: boolean; trial: boolean }): Way | null => (ways.provider ? "provider" : ways.link ? "link" : ways.trial ? "trial" : null);

/**
 * The shop. The price, the free days and the fee are those Adminium would charge today (`available`), not the ones a list was
 * loaded with; where it can't say, nothing can be bought, and the page says that.
 */
export async function readShop(port: MemberPort): Promise<Shop> {
  const [levels, opens, spaces, selling, legal] = await Promise.all([port.all("levels"), port.all("level_spaces"), port.all("shop_spaces"), port.memberships.available().catch(() => null), port.legal()]);
  const lines = spaces.map((r) => spaceOf(port, r));
  const plans = new Map((selling?.plans ?? []).map((p) => [p.key, p]));
  return {
    levels: levels.map((r) => {
      const its = opens.filter((o) => idOf(o["level_id"]) === String(r["id"]));
      const level = levelOf(r, lines.filter((s) => !s.free && its.some((o) => idOf(o["space_id"]) === s.id)), its.length > 0);
      const plan = plans.get(level.id);
      return plan === undefined ? level : { ...level, price: Number(plan.amount), trialDays: plan.trialDays, joiningFee: Number(plan.joiningFee ?? 0) };
    }),
    free: lines.filter((s) => s.free),
    spaces: lines,
    way: selling === null ? null : wayOf(selling.ways),
    texts: canSellBy(legal),
    ukRules: selling?.ukRules ?? false,
  };
}
/** The levels in pairs: the same name by the month and by the year is one column with a switch. */
export function columnsOf(levels: readonly Level[]): { key: string; name: string; month: Level | null; year: Level | null; other: Level | null }[] {
  const out: { key: string; name: string; month: Level | null; year: Level | null; other: Level | null }[] = [];
  for (const level of levels) {
    const at = level.period === "year" && level.every === 1 ? "year" : level.period === "month" && level.every === 1 ? "month" : "other";
    const mate = at === "other" ? undefined : out.find((c) => c.name === level.name && c[at] === null && c.other === null);
    if (mate !== undefined) mate[at] = level;
    else out.push({ key: level.id, name: level.name, month: null, year: null, other: null, [at]: level });
  }
  return out;
}

export interface OpenEvening { id: string; title: string; startsAt: string; where: string }
/** The next event a visitor may know of, or null. */
export async function readNextOpen(port: MemberPort): Promise<OpenEvening | null> {
  const [row] = (await port.page("next_open", { limit: 1 })).rows;
  return row === undefined ? null : { id: String(row["id"]), title: str(row["title"]) ?? "", startsAt: String(row["starts_at"]), where: str(row["where_kind"]) ?? "" };
}
export interface TeamLine { id: string; name: string; about: string | null; picture: string | null }
export const readTeam = async (port: MemberPort): Promise<TeamLine[]> => (await port.all("team")).map((r) => ({ id: String(r["id"]), name: str(r["name"]) ?? "", about: str(r["about"]), picture: port.picture("team", r, "picture") })).filter((m) => m.name !== "");

export interface Question { id: string; question: string; required: boolean }
export const readQuestions = async (port: MemberPort): Promise<Question[]> => (await port.all("join_questions")).slice(0, 5).map((r) => ({ id: String(r["id"]), question: str(r["question"]) ?? "", required: yes(r["required"]) }));
/** The house rules as they stand, a line each, and the version somebody agrees to. */
export async function readRules(port: MemberPort): Promise<{ version: number; lines: string[] } | null> {
  const [row] = (await port.page("house_rules", { limit: 1 })).rows;
  const version = num(row?.["version"]);
  return row === undefined || version === null ? null : { version, lines: (str(row["body"]) ?? "").split("\n").map((l) => l.trim()).filter((l) => l !== "") };
}
