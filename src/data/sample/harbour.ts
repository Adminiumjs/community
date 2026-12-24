/**
 * Pencil Harbour, a made-up community for people who draw, as rows of the app's own tables: read from `harbour.json`, with
 * what Adminium would work out worked out from the manifest's own rules (`worked.ts`). Both the bundle an owner adds from
 * Adminium (`bundle.ts`) and the community in memory (`memory.ts`) are made of it.
 *
 * Everybody in it is invented, every address is on example.com, and nothing in it can be sent or paid. A moment is written as
 * the clock on the wall in Hamburg, `2027-01-12 19:40` being now.
 *
 * WAITS: the community lets people in by hand, and sells. Adminium cannot hold a payment back until the yes yet, so here
 * anyone may join, and two people are still waiting from the days before.
 */
import { SKETCH } from "./pictures.ts";
import { addDays, instantIn } from "../../i18n/format.ts";
import { TABLES } from "../../manifest/tables.ts";
import written from "./harbour.json" with { type: "json" };
import { link, workOut, type Cell, type Row, type Rows } from "./worked.ts";

export const SAMPLE_NOW = written.now;
export const SAMPLE_ZONE = written.zone;
/** A moment on the wall in Hamburg, summer or winter. */
export const toIso = (moment: string): string => instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE);
export const SAMPLE_MOMENT = Date.parse(toIso(SAMPLE_NOW));

// A field that does not hold is left out of the file; the tests hold what is built from it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;
const inTeam = (id: string) => written.team.some((t) => t.id === id);
/** People of the team who cannot sign in, made with the sample. The owner is whoever added it. */
export const samplePeople = () => written.team.filter((t) => t.role !== "owner").map((t) => ({ key: t.id, name: t.name, email: `${t.id}@example.com`, role: "team" }));

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SPOKEN = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const spoken = (day: string) => SPOKEN.format(new Date(`${day}T12:00:00Z`)).replace(",", "");
/**
 * The whole community, so many days later: every date, and in what people wrote every weekday and every `{on:2027-01-09}`,
 * read out as "Sat 9 Jan". So "Thursday: drawing water, live" is about the evening it was, whichever day the sample is opened.
 */
function moved<T>(what: T, days: number): T {
  if (Array.isArray(what)) return what.map((x: unknown) => moved(x, days)) as T;
  if (typeof what === "object" && what !== null) return Object.fromEntries(Object.entries(what).map(([k, v]) => [k, moved(v as unknown, days)])) as T;
  if (typeof what !== "string") return what;
  if (/^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(what)) return (addDays(what.slice(0, 10), days) + what.slice(10)) as T;
  return what.replace(/\{on:([\d-]{10})\}/g, (_, day: string) => spoken(addDays(day, days))).replace(/\b(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day/g, (day) => WEEK[(((WEEK.indexOf(day) + days) % 7) + 7) % 7]!) as T;
}

const shift = (moment: string, minutes: number) => new Date(Date.parse(`${moment.replace(" ", "T")}:00Z`) + minutes * 60_000).toISOString().slice(0, 16).replace("T", " ");
const day = (moment: string) => moment.slice(0, 10);
const months = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
};
const euros = (cents: number) => cents / 100;

/** The rows, parents first: a link is `→label` until it is written. `days`: all of it so many days later (`moved`). */
export function sampleRows(days = 0): Rows {
  const data = moved(written, days);
  const now = data.now;
  const list = (name: string) => (data as unknown as Record<string, Loose[]>)[name]!;
  const PEOPLE = list("people");
  const on = <T,>(what: T): T => moved(what, days);
  const rows: Rows = new Map();
  const add = (table: string, row: Record<string, Cell | string[] | undefined>, label?: string) => {
    const kept: Row = {};
    if (label !== undefined) kept["@label"] = label;
    for (const [k, v] of Object.entries(row)) if (v !== undefined && v !== null) kept[k] = v as Cell;
    if (!rows.has(table)) rows.set(table, []);
    rows.get(table)!.push(kept);
  };
  const person = (id: string) => link(`person:${id}`);
  const space = (id: string) => link(`space:${id}`);
  const by = (id: string) => (inTeam(id) ? { by_team: true, team_id: link(`team:${id}`) } : { by_team: false, person_id: person(id) });
  const drawing = (name: string | null | undefined) => (name == null || !SKETCH.has(name) ? undefined : `#${name}`);
  const { settings } = data;

  // ── what stands on its own ──
  data.team.forEach((t) => add("team", { name: t.name, about: t.about.join(" ").slice(0, 300), picture: drawing(t.id === "mara" ? "av-mara" : null) }, `team:${t.id}`));
  data.spaces.forEach((s, i) => add("spaces", { created_at: s.from, name: s.name, about: s.about, kind: s.kind, access: s.access, door: "in", post_door: s.start === "team" ? "shut" : "in", on_shop: s.access !== "invited", picture: drawing(s.picture), position: i + 1 }, `space:${s.id}`));
  add("spaces", { created_at: on("2026-11-17 18:00"), name: "Members", kind: "members", access: "all", door: "in", post_door: "shut", comment_door: "shut", position: 99 }, "space:members");
  add("settings", {
    name: settings.name, tagline: settings.tagline, about: data.team[0]!.about.join("\n\n"), logo: drawing("logo"), cover: drawing("quay"), legal_name: "Pencil Harbour, Mara Lindqvist", address: "Pencil Quay 0, 00000 Harbour", country: settings.country, email: "hello@example.com",
    currency: settings.currency, vat_rate: settings.vat, joining: "open", free_joining: true, edit_hours: settings.edit_hours, quiet_after_days: settings.quiet_after_days, report_days: settings.report_days, legal_profile: "de", contact_reports: "authorities@example.com", sells_eu: true, eu_on: 1,
    members_space_id: space("members"), quiet_from: "22:00", quiet_to: "07:00",
  }, "settings");
  add("house_rules", { created_at: `${data.house.from} 18:00`, version: 1, body: data.house.rules.join("\n"), state: "current", from_on: data.house.from }, "rules:1");
  add("invitations", { created_at: `${data.house.from} 18:10`, label: "The evening class", code: "FERRYDRAWS", uses_most: 30, state: "active" }, "invitation:1");
  add("join_questions", { question: data.question, required: false, position: 1 }, "question:1");

  // ── levels ── The year's price is a level of its own.
  const priced = data.levels.filter((l) => l.price > 0);
  const LEVELS = [...priced.map((l) => ({ ...l, key: l.id, period: "month", amount: l.price })), ...priced.filter((l) => l.year !== undefined).map((l) => ({ ...l, key: `${l.id}-year`, period: "year", amount: l.year! }))];
  LEVELS.forEach((l, i) => {
    const year = l.period === "year";
    add("levels", { created_at: on("2026-11-21 10:00"), name: l.name, description: l.words, price: euros(l.amount), currency: settings.currency, period: l.period, trial_days: !year && (l.trial ?? 0) > 0 ? l.trial : undefined, minimum_periods: year ? 1 : undefined, notice_months: year ? 1 : undefined, pause_on: !year, pauses_a_year: year ? undefined : 1, pause_min_periods: year ? undefined : 1, pause_max_periods: year ? undefined : 3, on_shop: true, active: true, sort: i + 1 }, `level:${l.key}`);
    add("offer_copies", { created_at: on("2026-11-21 10:00"), level_id: link(`level:${l.key}`), name: l.name, text: l.words, price: euros(l.amount), currency: settings.currency, period: l.period, notice_months: year ? 1 : undefined, opens: l.spaces.map((s) => data.spaces.find((x) => x.id === s)!.name).join(", "), from_at: on("2026-11-21 10:00") }, `offer:${l.key}`);
    for (const s of l.spaces.filter((id) => data.spaces.find((x) => x.id === id)!.access === "levels")) add("level_spaces", { level_id: link(`level:${l.key}`), space_id: space(s) });
  });
  for (const level of rows.get("levels")!) level["offer_id"] = link(level["@label"]!.replace("level:", "offer:"));

  // ── people ──
  const everybody = [...PEOPLE, { ...data.former, id: "former" }, ...list("waiting").map((w) => ({ ...w, joined: w["asked"], state: "applied" }))] as Loose[];
  for (const p of everybody) {
    const id = String(p["id"]);
    const gone = id === "former";
    const joined = String(p["joined"]);
    const state = p["state"] === "late" ? "active" : String(p["state"]);
    add("people", {
      created_at: shift(joined, -4), ...(gone ? { forgotten_at: p["left"] } : { name: p["name"], email: `${id}@example.com`, language: "en-US", time_zone: p["zone"] ?? SAMPLE_ZONE }),
      adult: true, adult_at: shift(joined, -3), weekly_ok: p["weekly"] === true, weekly_asked_at: gone ? undefined : shift(joined, -3), announce_mails: p["announce"] !== false, visit: 1, seen_at: p["seen"], seen_before: p["seen"] === undefined ? undefined : shift(String(p["seen"]), -26 * 60),
    }, `person:${id}`);
    add("admissions", {
      created_at: shift(joined, -2), person_id: person(id), state, let_in_at: state === "applied" ? undefined : joined, asked_way: state === "applied" ? "approval" : "open", rules_version: 1,
      wants_level_id: p["wants"] === "harbour" ? link("level:harbour") : undefined, banned_at: state === "banned" ? data.money.viktor.bannedAt : undefined, left_at: gone ? p["left"] : undefined,
    }, `admission:${id}`);
    if (typeof p["answer"] === "string") add("join_answers", { admission_id: link(`admission:${id}`), question_id: link("question:1"), answer: p["answer"] });
    if (state === "applied" || gone) continue;
    const card = (data.cards as unknown as Record<string, string[]>)[id];
    add("profiles", { created_at: joined, person_id: person(id), space_id: space("members"), admission_id: link(`admission:${id}`), name: p["name"], picture: drawing(p["picture"] as string | undefined), about: card?.[0], ask_me: card?.[1] === "" ? undefined : card?.[1], place: p["place"], listed: card !== undefined }, `card:${id}`);
  }
  for (const s of data.spaces) {
    for (const id of s.people ?? []) add("space_people", { created_at: s.from, space_id: space(s.id), person_id: person(id), role: "member" });
    if (s.helper !== undefined) add("space_people", { created_at: s.from, space_id: space(s.id), person_id: person(s.helper), role: "helper" });
  }

  // ── memberships ── Paid from the day they joined, never before the levels were there.
  for (const p of PEOPLE.filter((x) => x["level"] !== "dockside")) {
    const id = String(p["id"]);
    const year = id === "greta";
    const key = year ? "harbour-year" : String(p["level"]);
    const level = LEVELS.find((l) => l.key === key)!;
    const money = (data.money as unknown as Record<string, Loose>)[id] ?? {};
    const trial = p["trial"] === true;
    // Noor looked around for a month first: still within the days to change one's mind.
    const began = id === "noor" ? `${data.money.noor.from} 19:10` : trial ? String(p["joined"]) : String(p["joined"]) < on("2026-11-21 12:00") ? on("2026-11-21 12:00") : String(p["joined"]);
    const step = year ? 12 : 1;
    const starts: string[] = [];
    // The first paid day: viktor's and the others' as the sample says, else their own.
    const first = String(money["paid"]?.[0] ?? (id === "viktor" ? on("2026-11-28") : id === "noor" ? data.money.noor.from : (level.trial ?? 0) > 0 && !trial ? day(shift(began, 7 * 1440)) : day(began)));
    // Free days have no paid ones yet.
    if (!trial) for (let on = first, n = 1; on <= day(now); on = months(first, step * n), n += 1) starts.push(on);
    const late = p["state"] === "late";
    if (late) starts.splice(0, starts.length, months(on("2027-01-10"), -1), on("2027-01-10"));
    const status = trial ? "trial" : late ? "past_due" : p["state"] === "banned" ? "ending" : "active";
    const last = trial ? undefined : starts.at(-1)!;
    const through = trial ? String(money["trialEnds"]) : late ? on("2027-01-10") : months(last!, step);
    add("memberships", {
      person_id: person(id), email: `${id}@example.com`, level_id: link(`level:${key}`), status, starts_at: began, paid_through: through, renews_at: status === "ending" ? undefined : `${through} 12:00`, trial_ends_at: trial ? `${through} 12:00` : undefined, way: "provider",
      legal_version: "1", terms_accepted_at: began, agreed_price: euros(level.amount), agreed_at: began, currency: settings.currency, early_start: true, joined_at: began, offer_id: link(`offer:${key}`), language: "en-US", ending_at: status === "ending" ? data.money.viktor.bannedAt : undefined, ends_at: status === "ending" ? `${through} 12:00` : undefined,
    }, `membership:${id}`);
    if (trial) add("membership_periods", { created_at: began, membership_id: link(`membership:${id}`), level_id: link(`level:${key}`), kind: "trial", starts_on: day(began), ends_on: through, amount: 0, due: 0, currency: settings.currency, state: "paid" }, `period:${id}:0`);
    starts.slice(-2).forEach((on, i, shown) => {
      const due = late && i === shown.length - 1;
      const label = `period:${id}:${String(i + 1)}`;
      add("membership_periods", { created_at: `${on} 12:00`, membership_id: link(`membership:${id}`), level_id: link(`level:${key}`), kind: "period", starts_on: on, ends_on: months(on, step), amount: euros(level.amount), due: euros(level.amount), currency: settings.currency, state: due ? "due" : "paid" }, label);
      if (!due) add("payments", { created_at: `${on} 12:00`, period_id: link(label), amount: euros(level.amount), currency: settings.currency, vat_rate: settings.vat, method: "online", paid_at: `${on} 12:00`, provider: "demo" });
    });
  }

  // ── talk ──
  const cardOf = new Map(PEOPLE.map((p) => [String(p["name"]), `card:${p["id"]}`]));
  const mention = (text: string, where: Record<string, Cell>, at: string) => {
    for (const [name, card] of cardOf) if (text.includes(`@${name}`)) add("mentions", { created_at: at, ...where, profile_id: link(card) });
  };
  const posts = list("posts");
  for (const p of posts) {
    add("posts", {
      created_at: p["at"], space_id: space(p["space"]), ...by(p["by"]), kind: p["kind"], title: p["title"] === "" ? undefined : p["title"], body: p["text"], pictures: p["pictures"]?.map((n: string) => `#${n}`), pinned_at: p["pinned"] === true ? p["at"] : undefined,
      state: p["state"], tell_all: p["mailed"] === true, space_access: data.spaces.find((s) => s.id === p["space"])!.access, nth: posts.filter((q) => q["by"] === p["by"] && q["at"] < p["at"]).length, helpful_id: p["helpful"] === undefined ? undefined : link(`answer:${p["helpful"]}`),
    }, `post:${p["id"]}`);
  }
  for (const c of list("comments"))
    add("comments", { created_at: c["at"], space_id: space(c["space"]), post_id: link(`post:${c["post"]}`), answers_id: c["answers"] === undefined ? undefined : link(`answer:${c["answers"]}`), ...by(c["by"]), body: c["text"], picture: drawing(c["picture"]), state: c["state"] }, `answer:${c["id"]}`);
  for (const p of posts) mention(p["text"], { space_id: space(p["space"]), post_id: link(`post:${p["id"]}`) }, p["at"]);
  for (const c of list("comments")) mention(c["text"], { space_id: space(c["space"]), comment_id: link(`answer:${c["id"]}`) }, c["at"]);
  // Who liked it: people who may read it, each once, and never whoever wrote it.
  const reads = (p: Loose, s: string) => {
    const where = data.spaces.find((x) => x.id === s)!;
    return p["state"] !== "banned" && (where.access === "all" || (where.access === "levels" ? where.levels!.includes(p["level"]) : where.people!.includes(p["id"]) || where.helper === p["id"]));
  };
  posts.forEach((p, n) => {
    const may = PEOPLE.filter((x) => reads(x, p["space"]) && x["id"] !== p["by"] && String(x["joined"]) < shift(p["at"], 4 * 1440));
    const many = Math.min(Number(p["likes"] ?? 0), may.length);
    for (let i = 0; i < many; i += 1) {
      const at = shift(p["at"], 20 + i * 37);
      add("likes", { created_at: at > now ? now : at, space_id: space(p["space"]), target: "post", post_id: link(`post:${p["id"]}`), person_id: person(String(may[(n * 7 + i) % may.length]!["id"])) });
    }
  });

  // ── events and the library ──
  for (const e of list("events")) {
    const soon = String(e["starts"]);
    const where = e["where"] === "place";
    add("events", {
      created_at: shift(soon, -12 * 1440), space_id: space(e["space"]), title: e["title"], body: e["what"], starts_at: soon, ends_at: e["ends"], where_kind: e["where"], place: where ? "Altona station, north exit" : undefined, call_link: where ? undefined : "https://call.example.com/harbour",
      link_from: where ? undefined : shift(soon, -60), link_until: where ? undefined : shift(String(e["ends"]), 1440), places: e["places"], team_id: link(`team:${e["host"] ?? "mara"}`), on_shop: e["id"] === "open", cancel_note: e["note"], state: e["state"],
    }, `event:${e["id"]}`);
    const may = PEOPLE.filter((x) => reads(x, e["space"]) && x["state"] === "active");
    for (const p of may.slice(0, Number(e["coming"] ?? e["came"] ?? 0))) add("event_replies", { created_at: shift(soon, -3 * 1440) > now ? shift(now, -1440) : shift(soon, -3 * 1440), space_id: space(e["space"]), event_id: link(`event:${e["id"]}`), person_id: person(String(p["id"])) });
  }
  // A film of our own waits for the gate to be asked at every piece of it: here it is a link.
  const shelves = [...new Set(list("library").map((x) => String(x["collection"])))];
  shelves.forEach((title, i) => add("collections", { space_id: space("recordings"), title, position: i + 1 }, `shelf:${String(i)}`));
  list("library").forEach((x, i) => {
    const kind = x["kind"] === "film" ? "film_link" : x["kind"] === "post" ? "post" : x["kind"] === "file" ? "file" : x["kind"];
    const post = kind === "post" ? (posts.find((p) => p["title"] === x["title"] || p["id"] === x["post"]) ?? posts.find((p) => p["space"] === "feedback" && p["helpful"] !== undefined)) : undefined;
    // The evening's own film: in the library the morning after, as the post in Announcements says.
    const ofHands = x["title"] === "Hands, live" && x["kind"] === "film";
    add("library_items", {
      created_at: on("2026-11-28 10:30"), collection_id: link(`shelf:${String(shelves.indexOf(String(x["collection"])))}`), space_id: space("recordings"), title: x["title"], picture: drawing(x["picture"] as string | undefined), about: typeof x["size"] === "string" ? x["size"] : undefined, kind: kind === "file" ? "link" : kind,
      film_link: kind === "film_link" ? `https://example.com/harbour/film-${String(i + 1)}` : undefined, link: kind === "link" || kind === "file" ? `https://example.com/harbour/${String(i + 1)}` : undefined, post_id: post === undefined ? undefined : link(`post:${post["id"]}`),
      event_id: ofHands ? link("event:hands") : undefined, position: i + 1, published_at: ofHands ? on("2026-12-16 10:30") : shift(on("2026-11-28 10:30"), i * 1440),
    }, `item:${String(i + 1)}`);
  });

  // ── keeping order ──
  const at = { r1: data.reports[0]!, r2: data.reports[1]!, r3: data.reports[2]! };
  const due = (moment: string) => ({ received_at: moment, due_other: `${shift(moment, settings.report_days * 1440).slice(0, 10)} 23:59` });
  const report = { source: "member", space_id: space("pier"), language: "en-US" };
  add("reports", { ...report, created_at: at.r1.at, ...due(at.r1.at), target: "comment", comment_id: link(`answer:${at.r1.comment!}`), reason: "rude", reporter_id: person("lucia"), state: "open" }, "report:1");
  add("reports", { ...report, created_at: at.r2.at, ...due(at.r2.at), target: "post", post_id: link(`post:${at.r2.post!}`), reason: "spam", reporter_id: person("aiko"), state: "decided", acted: true, decided_at: at.r2.decided }, "report:2");
  add("reports", { ...report, created_at: at.r3.at, ...due(at.r3.at), target: "post", post_id: link(`post:${at.r3.post!}`), reason: "rude", reporter_id: person("felix"), state: "decided", acted: true, decided_at: at.r3.decided }, "report:3");
  for (const h of data.hides) add("hides", { created_at: h.at, space_id: space("pier"), target: "post", post_id: link(`post:${h.post}`), reason: h.reason, rule: "No advertising.", helper_id: person(h.by) }, "hide:1");
  add("decisions", { created_at: at.r2.decided, report_id: link("report:2"), person_id: person("viktor"), admission_id: link("admission:viktor"), membership_id: link("membership:viktor"), post_id: link(`post:${at.r2.post!}`), basis: "rules", rule: "No advertising.", rules_version: 1, reason: data.hides[0]!.reason, given_at: at.r2.decided, was_member: true, money: "end_refund", state: "banned" }, "decision:1");
  add("decisions", { created_at: at.r3.decided, report_id: link("report:3"), person_id: person("oskar"), admission_id: link("admission:oskar"), post_id: link(`post:${at.r3.post!}`), basis: "rules", rule: data.house.rules[0], rules_version: 1, reason: "You wrote about Leo, not about the drawing.", days: 7, given_at: at.r3.decided, until: String(at.r3.until).slice(0, 10), state: "paused" }, "decision:2");
  add("objections", { created_at: at.r3.objection!.at, target: "decision", decision_id: link("decision:2"), person_id: person("oskar"), text: at.r3.objection!.text, state: "open" });

  // ── written to the team ── A conversation's words are in the order they were written.
  const talks: [who: string, subject: string, state: string, words: [when: string, body: string, team?: string][]][] = on([
    ["felix", "The open table", "answered", [["2027-01-09 12:10", "Can I bring a friend on Tuesday?"], ["2027-01-09 12:45", "Yes, if they join first. It costs nothing.", "ben"]]],
    ["zoe", "A recording stays black", "answered", [["2027-01-10 17:20", "\"Hands, live\" stays black on my tablet."], ["2027-01-10 18:05", "Open it in the browser of the tablet, not out of the mail.", "mara"], ["2027-01-10 18:40", "Thank you, that worked."]]],
    ["henrik", "My name card", "open", [["2027-01-12 11:05", "My card is on the other boat. Friday?"]]],
    ["elif", "Stopping in the free week", "open", [["2027-01-12 16:05", "Do I pay anything if I stop before Tuesday?"]]],
  ]);
  for (const [who, subject, state, words] of talks) {
    add("threads", { created_at: words[0]![0], person_id: person(who), subject, state }, `thread:${who}`);
    for (const [when, body, team] of words) add("thread_messages", { created_at: when, thread_id: link(`thread:${who}`), person_id: person(who), from_team: team !== undefined, team_id: team === undefined ? undefined : link(`team:${team}`), body });
  }

  workOut(TABLES, rows);
  return rows;
}
