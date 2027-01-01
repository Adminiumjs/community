/**
 * A SMALL COMMUNITY ON A REAL SERVER, for the files that stand before its doors as the people do: a visitor, somebody still
 * waiting, a member of the free level, paying ones, a banned one, a helper, and the owner and the team at their own screens,
 * each through the app's own two sides. Money is Adminium's demo service.
 *
 * Each file has a community of its own, so the files run beside each other. The server's clock starts on a Tuesday evening
 * and moves only when a test moves it.
 */
import { afterAll, beforeAll, expect, vi } from "vitest";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { createPublicClient, type PublicClient } from "@adminiumjs/public-client";

import PICTURES from "../data/core/door-pictures.json" with { type: "json" };
import DOORS from "../data/core/doors.json" with { type: "json" };
import { livePort } from "../data/core/live.ts";
import { Refused, type Door, type MemberPort } from "../data/core/port.ts";
import { rawCalls } from "../data/core/raw.ts";
import { staysIn } from "../data/core/stays-in.ts";
import { KEY } from "../manifest/build.ts";
import { liveTeam } from "../staff/live.ts";
import type { TeamPort } from "../staff/port.ts";
import { appBundle, boot, Caller, missing, ok, until, type Bundle, type Engine, type Server } from "./contract-harness.ts";

/** Why it can't run here, or null. */
export const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
/** Each file takes four ports an engine from its own place after `CONTRACT_PORT_BASE` (5681). */
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 5681);
const FILES = ["install", "spaces", "own", "ban", "team", "leaving", "join", "talk", "run", "people", "order", "sample", "mails", "sweep", "review", "first", "more", "currency"] as const;
export type FileName = (typeof FILES)[number];
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
/** Tuesday 12 January 2027, 19:40 in Hamburg. */
export const NOW = Date.parse("2027-01-12T18:40:00Z");
export const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];
export const ZONE = "Europe/Berlin";

export type Row = Record<string, unknown>;
export interface Mail { subject: string; text: string; html: string; to: string[] }
/** Somebody at the members' side: the page's port, and the same doors asked by hand, as an attacker would. */
export interface Person {
  key: string;
  email: string;
  /** Their row's number, once they signed in. */
  id: string;
  port: MemberPort;
  client: PublicClient;
  /** Any request with this browser's key and sign-in. */
  ask<T = unknown>(method: string, path: string, body?: unknown, more?: Record<string, string>): Promise<{ status: number; code: string | undefined; body: T; bytes: Buffer }>;
  /** What their browser gets for the address of a picture or a film, in the same tab: no key goes along, only the tab's cookies. */
  loads: (address: string, headers?: Record<string, string>) => Promise<{ status: number; bytes: Buffer }>;
}
export interface Staff { caller: Caller; id: string; port: TeamPort }

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export const aPicture = (): Blob => new Blob([new Uint8Array(PNG)], { type: "image/png" });

/** What a refused promise was refused with: Adminium's code, or "nothing refused". */
export const refusal = async (work: Promise<unknown>): Promise<string> =>
  work.then(
    () => "nothing refused",
    (error: unknown) => (error instanceof Refused ? error.code : ((error as { code?: string }).code ?? String(error))),
  );

/** Opens the community before the file's tests and closes it after. Call it inside a `describe`, once for each engine. */
// Clocks are moved and e-mails waited for: thirty seconds are not enough for a person's whole story.
vi.setConfig({ testTimeout: 300_000 });

/**
 * `bare`: the app is installed and nothing else is done, in Adminium or in the community. `currency`: Adminium's own. `packed`:
 * another package than this repo's.
 */
export function communityOn(engine: Engine, file: FileName, settings: Row = {}, bare = false, { currency = "EUR", packed }: { currency?: string; packed?: Bundle } = {}) {
  const port = PORT_BASE + FILES.indexOf(file) * 12 + (["sqlite", "postgres", "mysql"] as const).indexOf(engine) * 4;
  const base = `http://127.0.0.1:${String(port)}`;
  let booted: Server | null = null;
  const up = (): Server => {
    if (booted === null) throw new Error("the server is not up yet");
    return booted;
  };
  const owner: Staff = { caller: new Caller(base, { origin: base }), id: "", port: null as never };
  let connectionId = "";
  let ids: Record<string, string> = {};
  let [clock, setAt] = [NOW, Date.now()];
  /** The server's clock, as a page works it out. */
  const now = () => clock + (Date.now() - setAt);
  const iso = (at: number) => new Date(at).toISOString();
  const later = async (at: number) => {
    const far = at - now() > 3 * HOUR;
    await up().setClock(at);
    [clock, setAt] = [at, Date.now()];
    // A day's sign-in is over by then. Whoever else is needed after a long way signs in again themselves (`again`).
    if (!far) return;
    await owner.caller.signIn(ADMIN.email, ADMIN.password);
    // Signed in anew, their page is a new one too.
    if ((owner.port as TeamPort | null) !== null) owner.port = await portOf(owner.caller);
  };

  // ── rows, as the owner unless said otherwise ──
  const url = (ref: string) => {
    if (ids[ref] === undefined) throw new Error(`no table "${ref}"`);
    return `/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref])}`;
  };
  const rows = async (ref: string, caller = owner.caller): Promise<Row[]> => {
    const out: Row[] = [];
    for (let at = 0; ; at += 200) {
      const page = ok(await caller.get<{ data: Row[] }>(`${url(ref)}?limit=200&offset=${String(at)}`)).data;
      out.push(...page);
      if (page.length < 200) return out;
    }
  };
  const row = async (ref: string, id: unknown) => (await rows(ref)).find((r) => String(r["id"]) === String(id))!;
  const make = async (ref: string, values: Row, caller = owner.caller): Promise<Row> => ok(await caller.post<{ data: Row }>(url(ref), { values }), 201).data;
  const set = async (ref: string, id: unknown, values: Row, caller = owner.caller): Promise<Row> => ok(await caller.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values })).data;
  /** A file into a column of the team's, as their screen hands it in: what it answers is the value to write. */
  const upload = async (ref: string, column: string, bytes = PNG, name = "one.png", caller = owner.caller) => {
    const sent = await caller.post<{ file?: { id: string }; data?: { id: string } }>(`/api/v1/files?connectionId=${connectionId}&table=${encodeURIComponent(ids[ref]!)}&column=${column}&filename=${name}`, bytes);
    if (sent.status >= 300) throw new Error(`upload: ${String(sent.status)} ${JSON.stringify(sent.body)}`);
    return (sent.body.file ?? sent.body.data)!.id;
  };

  // ── mail ──
  const mails = async (to?: string): Promise<Mail[]> => {
    const list = (await (await fetch(`${up().sink}/messages`)).json()) as (Omit<Mail, "to"> & { to: unknown })[];
    const all = list.map((m) => ({ ...m, to: (Array.isArray(m.to) ? m.to : [m.to]).map((t) => (typeof t === "string" ? t : JSON.stringify(t))) }));
    return to === undefined ? all : all.filter((m) => m.to.some((t) => t.toLowerCase().includes(to.toLowerCase())));
  };
  /**
   * How often somebody was written to about something, by the community's own list. While payments are rehearsed, Adminium sends
   * every e-mail to the owner who rehearses, so an inbox does not say who was meant.
   */
  const told = async (person: Person, kind: string): Promise<number> => (await rows("outbox")).filter((m) => String(m["person_id"]) === person.id && m["kind"] === kind && m["status"] === "sent").length;
  /** The e-mails of a kind as they went out, to whomever. */
  /** E-mails the server did not get out the first time, or not yet, and why. */
  const lateMail = async (): Promise<string> => {
    const { data } = ok(await owner.caller.get<{ data: { kind: string; status: string; attempts: number; lastError: string | null }[] }>("/api/v1/jobs?kind=email.send&limit=100"));
    return data.filter((job) => job.attempts > 1 || job.lastError !== null || job.status !== "succeeded").map((job) => `${job.status} after ${String(job.attempts)}: ${job.lastError ?? "no reason given"}`).join("\n");
  };
  /** Waits for what Adminium queued before. It takes two a second, so the e-mails of days gone by keep a rule waiting. */
  const idle = () => until(async () => (ok(await owner.caller.get<{ data: { runAt: number }[] }>("/api/v1/jobs?status=pending&limit=100")).data.some((job) => job.runAt <= now()) ? undefined : true), "the queue to be empty", 120_000, 500);
  const letters = async (subject: RegExp) => (await mails()).filter((m) => subject.test(m.subject));

  // ── the members' side ──
  /** A browser that opens the page. With `buys`, it is the tab of the owner rehearsing: what is bought in it is a test. */
  const visitor = async (key = "visitor", buys = false): Promise<Person> => {
    const doc = ok(await (buys ? owner.caller : new Caller(base)).get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`));
    let device: string | null = null;
    const go = ((input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set("origin", base);
      if (buys) for (const [k, v] of Object.entries(owner.caller.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
      return fetch(input, { ...init, headers });
    }) as typeof fetch;
    const client = createPublicClient({
      baseUrl: base,
      publishableKey: doc.publishableKey,
      humanCheck: { claim: true, refs: [DOORS.sign_ups, DOORS.report_outside, DOORS.withdrawal_notices] },
      deviceStore: { get: () => device, set: (token: string | null) => void (device = token) },
      fetch: go,
    } as never)!;
    const held = staysIn(client, rawCalls({ baseUrl: base, publishableKey: doc.publishableKey, client, fetch: go }), () => undefined);
    const person: Person = {
      key,
      email: `${key}.${file}.${engine}@community-members.dev`,
      id: "",
      client,
      port: livePort(held.client, held.raw, await client.config(), { zone: ZONE, currency: "EUR", offsetMs: clock - setAt, baseUrl: base }),
      ask: async (method, path, body, more = {}) => {
        const held = client.session();
        const auth: Record<string, string> = { authorization: `Bearer ${doc.publishableKey}`, origin: base, ...(held === null ? {} : { "x-adminium-public-session": held.token }), ...(buys ? owner.caller.sessionHeaders(method) : {}), ...more };
        const res = await fetch(`${base}${path.startsWith("/") ? path : `/api/v1/public/${path}`}`, { method, redirect: "manual", headers: { ...auth, ...(body === undefined ? {} : { "content-type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
        const bytes = Buffer.from(await res.arrayBuffer());
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(bytes.toString("utf8"));
        } catch {
          // bytes
        }
        return { status: res.status, code: (parsed as { error?: { code?: string } } | null)?.error?.code, body: parsed as never, bytes };
      },
      loads: async (address, headers = {}) => {
        const res = await go(new URL(address, base).href, { headers });
        return { status: res.status, bytes: Buffer.from(await res.arrayBuffer()) };
      },
    };
    return person;
  };
  const signIn = async (person: Person, keep = false): Promise<void> => {
    const before = (await mails(person.email)).length;
    await person.port.sendLink(person.email, "en-US");
    const mail = await until(async () => (await mails(person.email)).slice(before).find((m) => /\/c#/.test(m.text)), `the sign-in mail for ${person.key}`, 60_000, 250);
    if (!(await person.port.enter({ token: /\/c#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]! }, keep))) throw new Error(`the link did not open for ${person.key}`);
  };
  /** The same person after half an hour away or more: signed in once again, as they would have to be; `keep`, to stay so on this device. */
  const again = async (person: Person, keep = false): Promise<void> => {
    await later(now() + 61_000);
    await signIn(person, keep);
  };
  /** Signed in by the link in the mail, and 18: with an account, and not in the community yet. */
  const account = async (key: string, buys = false): Promise<Person> => {
    // Adminium takes five sign-ins a minute from one address: each waits its minute, on the server's clock.
    await later(now() + 61_000);
    if (buys) ok(await owner.caller.put("/api/v1/payments/rehearsal", { on: true }));
    const person = await visitor(key, buys);
    await signIn(person);
    const [me] = (await person.port.page("people")).rows;
    person.id = String(me!["id"]);
    await person.port.change("me", person.id, { adult: true, name: `${key} Legal-Name` });
    await idle();
    return person;
  };
  const admissionOf = async (person: Person): Promise<Row> => (await rows("admissions")).find((a) => String(a["person_id"]) === person.id)!;
  /** Asks to join; where anybody may, they are in when this returns, with a name card. */
  const asks = async (person: Person, values: Row = {}): Promise<Row> => {
    const [rules] = await rows("house_rules");
    return person.port.make("ask", { rules_version: rules?.["version"] ?? 1, ...values } as never);
  };
  /** `tab`: in the owner's rehearsing tab, so they may buy; with a level they have bought it. */
  const member = async (key: string, level?: Row, startNow = true, tab = level !== undefined): Promise<Person> => {
    const person = await account(key, tab);
    await asks(person);
    const admission = await until(async () => { const a = await admissionOf(person); return a["let_in_at"] === null ? undefined : a; }, `${key} to be let in`, 30_000, 200);
    await person.port.make("make_card", { admission_id: String(admission["id"]), name: `${key} Card` });
    if (level !== undefined) await buys(person, level, startNow);
    return person;
  };
  /** Buys a level on the community's page and pays on the demo service; back when it runs, or waits for its first day. `through`: Adminium itself, as an older page asked. */
  const buys = async (person: Person, level: Row, startNow = true, through: Pick<PublicClient["memberships"], "start"> = person.port.memberships): Promise<string> => {
    const started = await through.start({ plan: String(level["id"]), way: "provider", locale: "en-US", legal: { version: "1", earlyStart: startNow } } as never);
    const signup = new URL((started as { url: string }).url, base).pathname.split("/").filter((p) => p !== "").at(-1)!;
    ok(await owner.caller.post(`/pay/api/demo/membership/${signup}`, { action: "succeeds" }));
    const running = await until(async () => (await person.port.memberships.mine()).memberships.find((m) => ["active", "trialing", "scheduled"].includes(m.status)), `${person.key}'s membership`, 60_000, 300);
    return String(running.id);
  };

  /** Asks at a door by hand. Adminium counts requests by the minute: past them, the server's clock moves on by one. */
  const ask = async <T = Row>(person: Person, method: string, path: string, body?: unknown) => {
    for (let n = 0; ; n += 1) {
      const reply = await person.ask<{ data: T }>(method, path, body);
      if (reply.status !== 429 || n > 3) return reply;
      await later(now() + 61_000);
    }
  };
  const door = (name: Door, id?: unknown) => `records/${DOORS[name as Door]}${id === undefined ? "" : `/${String(id)}`}`;
  const write = (person: Person, name: Door, values: Row, children?: Record<string, Row[]>) => ask(person, "POST", door(name), { values, ...(children === undefined ? {} : { children: Object.fromEntries(Object.entries(children).map(([k, list]) => [k, list.map((v) => ({ values: v }))])) }) });
  const edit = (person: Person, name: Door, id: unknown, values: Row) => ask(person, "PATCH", door(name, id), { values });
  const list = async (person: Person, name: Door): Promise<Row[]> => {
    const reply = await ask<Row[]>(person, "GET", `${door(name)}?limit=50`);
    return reply.status === 200 ? reply.body.data : [];
  };
  /** Whether they get to see a member picture, by the address Adminium gives them; null where the column is a file. */
  const shot = async (person: Person, name: Door, id: string, column: string): Promise<boolean | null> => {
    if (!((PICTURES as Record<string, string[]>)[DOORS[name]] ?? []).includes(column)) return null;
    for (let n = 0; ; n += 1)
      try {
        const [link] = await person.client.pictureLinks(DOORS[name], column, [id]);
        if (link === undefined) return false;
        const got = await person.loads(link.small);
        return got.status === 200 && got.bytes.length > 0;
      } catch (error) {
        if ((error as { status?: number }).status !== 429) return false;
        if (n > 3) throw error;
        await later(now() + 61_000);
      }
  };
  /** A decision about somebody, made as the team's screen makes it: written, then given. */
  const decide = async (about: Person, state: string, more: Row = {}, caller = owner.caller): Promise<Row> => {
    const admission = await admissionOf(about);
    const made = await make("decisions", { person_id: about.id, admission_id: admission["id"], reason: "For this test.", ...more }, caller);
    return set("decisions", made["id"], { state }, caller);
  };
  /** A space with a level on sale that opens it, or without one. */
  const space = async (name: string, more: Row = {}, level?: Row): Promise<string> => {
    const made = await make("spaces", { name, kind: "talk", access: level === undefined ? "all" : "levels", door: "in", ...more });
    if (level !== undefined) await make("level_spaces", { level_id: level["id"], space_id: made["id"] });
    return String(made["id"]);
  };
  /** The space with the member list, as the owner's first visit makes it: without it no card is shown to anybody. */
  const memberList = async (): Promise<void> => {
    const [settings] = await rows("settings");
    await set("settings", settings!["id"], { members_space_id: await space("Members", { kind: "members", post_door: "shut" }) });
  };
  /** On sale, with the copy of its offer that whoever buys it keeps. */
  const level = async (name: string, more: Row = {}): Promise<Row> => {
    const made = await make("levels", { name, price: "19.00", period: "month", active: true, on_shop: true, ...more });
    const offer = await make("offer_copies", { level_id: made["id"], name, text: `What ${name} opens`, price: made["price"], period: made["period"], legal_version: "1" });
    return set("levels", made["id"], { offer_id: offer["id"] });
  };

  // ── the team's side ──
  const portOf = async (caller: Caller): Promise<TeamPort> => {
    const doc = ok(await caller.get<Record<string, unknown>>(`/apps/${KEY}/staff/surface-config.json`));
    return liveTeam(parseStaffConfig(doc as never, { base: `/apps/${KEY}/staff/` })!, async () => caller.sessionHeaders("POST")["x-adminium-csrf"] ?? "", caller.fetcher());
  };
  /** A person of the team, with one role of the app, set up as the staff side sends them to. */
  const hire = async (key: string, role = "Team"): Promise<Staff> => {
    const { roles } = ok(await owner.caller.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles"));
    const email = `${key}.${file}.${engine}@community-staff.dev`;
    const made = ok(await owner.caller.post<{ invite: { token: string }; user: { id: string } }>("/api/v1/users", { email, name: `${key} of the team`, roleIds: [roles.find((r) => r.name === role)!.id] }), 201);
    const password = `${crypto.randomUUID()}Aa1!`;
    ok(await new Caller(base, { origin: base }).post("/api/v1/auth/password/reset", { token: made.invite.token, newPassword: password }));
    const caller = new Caller(base, { origin: base });
    await caller.signInToScreens(email, password, KEY);
    await caller.setUpSecondFactor(password, now());
    return { caller, id: made.user.id, port: await portOf(caller) };
  };

  beforeAll(async () => {
    booted = await boot(engine, port, `com_${file}_${engine}${SUFFIX}`, { CONTRACT_NOW: String(NOW) });
    [clock, setAt] = [NOW, Date.now()];
    await owner.caller.signIn(ADMIN.email, ADMIN.password);
    await later(NOW);
    connectionId = ok(await owner.caller.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
    ok(await owner.caller.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency }));
    const app = packed ?? appBundle();
    const sent = await owner.caller.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
    expect([200, 201], JSON.stringify(sent.body).slice(0, 1500)).toContain(sent.status);
    const body = { key: app.key, version: app.version, connectionId };
    const { plan } = ok(await owner.caller.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body));
    expect(plan.installable, JSON.stringify({ ...plan, create: undefined, references: undefined }).slice(0, 3000)).toBe(true);
    const installed = ok(await owner.caller.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
    expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
    const schema = ok(await owner.caller.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
    ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(`${KEY}_`)).map((t) => [t.name.replace(`${KEY}_`, ""), t.id]));
    if (bare) return void (owner.port = await portOf(owner.caller));
    ok(await owner.caller.put("/api/v1/public-api", { enabled: true }));
    ok(await owner.caller.put("/api/v1/settings/email", { publicOrigin: base }));
    ok(await owner.caller.put("/api/v1/privacy/notice", { businessName: "Pencil Harbour", noticeUrl: "https://harbour.example/privacy" }));
    await make("settings", { name: "Pencil Harbour", joining: "open", currency: "EUR", country: "DE", legal_profile: "de", email: `hello.${file}.${engine}@community-staff.dev`, ...settings });
    const rules = await make("house_rules", { version: 1, body: "Be kind.\nNo advertising." });
    await set("house_rules", rules["id"], { state: "current" });
    ok(await owner.caller.post("/api/v1/payments/apps/switch", { connectionId, appKey: KEY, enabled: true }));
    const table = ok(await owner.caller.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!;
    ok(await owner.caller.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "grace", graceDays: 7, ways: ["provider"], trialsOn: true, trialsNeedCard: true } }));
    ok(await owner.caller.put("/api/v1/payments/rehearsal", { on: true }));
    owner.port = await portOf(owner.caller);
  }, 600_000);
  afterAll(async () => {
    const odd = booted?.log().split("\n").filter((line) => /"level":(50|60)/.test(line)) ?? [];
    if (odd.length > 0) console.warn(engine, "errors in the server's log:", odd.length, odd.slice(0, 4).join("\n").slice(0, 3000));
    const late = booted === undefined ? "" : await lateMail().catch(() => "");
    if (late !== "") console.warn(engine, "e-mails that did not go out at once:", late.slice(0, 1500));
    await booted?.stop();
  });

  return { base, owner, connection: () => connectionId, now, later, again, iso, url, rows, row, make, set, upload, mails, told, letters, lateMail, visitor, account, asks, admissionOf, member, buys, ask, door, write, edit, list, shot, decide, space, memberList, level, hire, portOf, log: () => up().log() };
}
export type Community = ReturnType<typeof communityOn>;
