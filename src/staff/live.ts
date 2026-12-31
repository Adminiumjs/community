/** The team's port on a live install: the person's own Adminium session, so every read and write is held to their rights. */
import { createSessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import { hurried } from "../data/core/pace.ts";
import type { LegalKind } from "../data/core/port.ts";
import { APP_KEY } from "../surface-nav.ts";
import type { Answer, Colleague, Condition, MoneyPanel, PanelPeriod, Question, Row, RowsQuery, TableAction, TeamMe, TeamPort, WeeklyLack } from "./port.ts";

/** Adminium's data route answers at most this many rows at once. */
const PAGE = 200;
/** And this many questions. */
const AT_ONCE = 40;
/** The longest list of keys asked about in one question. */
const ASK = 100;

/** The roles that open the team's side: this app's own, and those of whoever runs the install. */
const OPENS = new Set([`${APP_KEY}-team`, "super-admin", "admin"]);

/** Whoever may change the settings is the owner, whichever role else they hold. */
export const roleOf = (slugs: readonly string[], ownsSettings: boolean): TeamMe["role"] => (ownsSettings ? "owner" : slugs.includes(`${APP_KEY}-team`) ? "team" : null);

// A key is text everywhere in this app, as it stands in an address; Adminium hands it out as a number.
const keyed = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]));

export function liveTeam(config: StaffConfig, refreshToken: () => Promise<string | null>, fetchImpl?: typeof fetch): TeamPort {
  const { tables } = config;
  const transport = createSessionTransport({
    tableOfRef: tables,
    connectionId: config.connectionId ?? undefined,
    installId: config.installId,
    staff: { csrfToken: config.csrfToken, timezone: config.timezone, timezoneSource: config.timezoneSource, serverTimezone: config.serverTimezone, currency: config.currency },
    refreshToken,
    fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
      const reply = await (fetchImpl ?? globalThis.fetch)(input, init);
      if (reply.status === 429) hurried(Number(reply.headers.get("retry-after")) || null);
      return reply;
    },
  });
  // What Adminium has set, as this page last heard it: one chosen here counts at once.
  let currency = config.currency;
  const offset = config.now === null ? 0 : Date.parse(config.now) - Date.now();
  // A write needs the session's token, which `config()` reads: asked once.
  let ready: Promise<unknown> | null = null;
  const send = async <T,>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<T> => {
    await (ready ??= transport.port.config());
    return transport.mutate<T>(path, method, body);
  };
  const real = (table: string): string => {
    const name = tables[table];
    if (name === undefined) throw new Error(`the app has no table "${table}" here`);
    return name;
  };
  const path = async (table: string) => `/api/v1/data/${encodeURIComponent(await transport.connection())}/${encodeURIComponent(real(table))}`;
  const allowed = config.access?.tables;
  const can = (table: string, action: TableAction) => (allowed === undefined ? tables[table] !== undefined : (allowed[table] ?? allowed[tables[table] ?? ""] ?? []).includes(action));
  const me: TeamMe = {
    id: config.user?.id ?? null, name: config.user?.name ?? "", email: config.user?.email ?? "", secondFactorNeeded: config.secondFactorNeeded, can,
    role: roleOf((config.access?.roles ?? []).map((r) => r.slug), can("settings", "update")),
  };

  const asked = (where: Condition[], any: Condition[]) => {
    const all = [...where, ...(any.length === 0 ? [] : [{ or: any }])];
    return all.length === 0 ? {} : { where: { and: all } };
  };
  /** Nothing is in an empty list, so nobody is asked. */
  const askedForNone = (where: Condition[]) => where.some((w) => w.op === "in" && (w.value as unknown[]).length === 0);
  const read = async (table: string, { where = [], any = [], order = "id.asc", most = Number.POSITIVE_INFINITY }: RowsQuery): Promise<Row[]> => {
    const out: Row[] = [];
    while (out.length < most) {
      const limit = Math.min(PAGE, most - out.length);
      const { data } = await transport.port.list<Row>(table, { limit, offset: out.length, order, ...asked(where, any) });
      out.push(...data.map(keyed));
      if (data.length < limit) break;
    }
    return out;
  };
  const sampleAt = `/api/v1/apps/${APP_KEY}/sample-data`;

  return {
    source: "live",
    me: () => me,
    now: () => Date.now() + offset,
    zone: () => config.timezone ?? config.serverTimezone ?? "UTC",
    currency: () => currency ?? "EUR",
    // Only who may change a connection reads it here; everybody else knows its currency from the page's own config.
    adminium: async () => {
      try {
        currency = (await transport.get<{ currency?: string | null }>(`/api/v1/connections/${encodeURIComponent(await transport.connection())}`)).currency ?? null;
        return { currency, mayChange: true };
      } catch {
        return { currency, mayChange: false };
      }
    },
    setCurrency: async (code) => {
      currency = (await send<{ currency?: string | null }>(`/api/v1/connections/${encodeURIComponent(await transport.connection())}`, "PATCH", { currency: code })).currency ?? code;
    },
    rows: async (table, query = {}) => {
      const where = query.where ?? [];
      if (askedForNone(where)) return [];
      // A long list of keys is asked about in parts.
      const long = where.find((w) => w.op === "in" && (w.value as unknown[]).length > ASK);
      if (long === undefined) return read(table, query);
      const keys = long.value as unknown[];
      const parts: Row[][] = [];
      for (let i = 0; i < keys.length; i += ASK) parts.push(await read(table, { ...query, where: where.map((w) => (w === long ? { ...w, value: keys.slice(i, i + ASK) } : w)) }));
      return parts.flat();
    },
    page: async (table, { where = [], any = [], order = "id.asc", offset: from = 0, limit = 50 } = {}) => {
      if (askedForNone(where)) return { rows: [], total: 0 };
      const { data, total } = await transport.port.list<Row>(table, { limit: Math.min(limit, PAGE), offset: from, order, count: true, ...asked(where, any) });
      return { rows: data.map(keyed), total: total ?? from + data.length };
    },
    ask: async <K extends string>(questions: Record<K, Question>) => {
      interface Result { rows?: Row[]; value?: number | string | null; items?: { key: unknown; value: number | string }[] }
      const connectionId = await transport.connection();
      const out: Record<string, Answer> = {};
      const open: [string, Question][] = [];
      for (const [key, q] of Object.entries<Question>(questions)) {
        if (askedForNone(q.where ?? [])) out[key] = { ok: true, rows: [], n: 0, by: new Map() };
        else open.push([key, q]);
      }
      for (let i = 0; i < open.length; i += AT_ONCE) {
        const requests = open.slice(i, i + AT_ONCE).map(([instanceId, q]) => ({
          instanceId,
          descriptor: {
            connectionId, source: { name: real(q.table) }, filters: [...(q.where ?? []), ...((q.any ?? []).length === 0 ? [] : [{ or: q.any }])],
            ...(q.by !== undefined ? { shape: "categorical", groupBy: [q.by], aggregations: [{ fn: "count", alias: "n" }], limit: 1000 }
              : q.count === true ? { shape: "single-metric", aggregations: [{ fn: "count", alias: "n" }] }
              : { shape: "record-list", limit: Math.min(q.most ?? PAGE, PAGE), orderBy: (q.order ?? "id.asc").split(",").map((o) => ({ column: o.split(".")[0], dir: o.split(".")[1] ?? "asc" })) }),
          },
        }));
        // Adminium keeps an answer for half a minute, by its `params` too: every look is a new one.
        const { results } = await send<{ results: Record<string, { ok: true; result: Result } | { ok: false }> }>("/api/v1/widget-data/batch", "POST", { requests, params: { asked: Date.now() } });
        for (const { instanceId } of requests) {
          const said = results[instanceId];
          out[instanceId] = said?.ok !== true ? { ok: false } : { ok: true, rows: (said.result.rows ?? []).map(keyed), n: Number(said.result.value ?? 0), by: new Map((said.result.items ?? []).map((x) => [String(x.key), Number(x.value)])) };
        }
      }
      return out as Record<K, Answer>;
    },
    create: async (table, values) => keyed((await send<{ data: Row }>(await path(table), "POST", { values })).data),
    update: async (table, id, patch, from) => keyed((await send<{ data: Row }>(`${await path(table)}/${encodeURIComponent(id)}`, "PATCH", { values: patch, ...(from === undefined ? {} : { from }) })).data),
    remove: async (table, id) => {
      await send(`${await path(table)}/${encodeURIComponent(id)}?confirm=true`, "DELETE");
    },
    upload: async (table, column, file, name) => (await transport.upload(file, { filename: name, connectionId: await transport.connection(), table: real(table), column })).file.id,
    file: async (id) => URL.createObjectURL((await transport.bytes(`/api/v1/files/${encodeURIComponent(id)}/content`)).blob),
    money: async (id) => {
      const ask = new URLSearchParams({ connectionId: await transport.connection(), table: await transport.tableId(real("memberships")), memberKey: id });
      interface Reply { membership: { id: string; status: string; cancelAtPeriodEnd: boolean; paidThrough: string | null; endedAt: string | null; graceEndsAt: string | null }; actions: string[]; unused: { amount: string } | null; priceConsent: boolean; priceOffer: { amount: string; acceptedAt: string | null } | null; plans: { key: string; name: string; amount: string }[]; periods: { id: string; kind: PanelPeriod["kind"]; state: string; amount: string; startsAt: string; endsAt: string; attemptId: string | null; periodKey: string | null }[]; deskWays: string[] }
      let reply: Reply | null;
      try {
        reply = (await transport.get<{ data: Reply | null }>(`/api/v1/payments/memberships/member?${ask.toString()}`)).data;
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
      if (reply === null) return null;
      const m = reply.membership;
      const { unused, priceOffer: offer } = reply;
      // The oldest first, as anybody would settle them; they come newest first.
      const due = reply.periods.filter((p) => p.state === "due" && p.periodKey !== null).at(-1);
      return {
        id: m.id, status: m.status, endsAt: m.endedAt ?? (m.cancelAtPeriodEnd ? m.paidThrough : null), graceEndsAt: m.graceEndsAt, actions: reply.actions, unused: unused === null ? null : Number(unused.amount),
        priceConsent: reply.priceConsent, priceOffer: offer === null ? null : { amount: Number(offer.amount), accepted: offer.acceptedAt !== null },
        plans: reply.plans.map((p) => ({ id: p.key, name: p.name, amount: Number(p.amount) })),
        due: due === undefined || !reply.actions.includes("desk-payment") ? null : { periodId: due.id, amount: Number(due.amount) },
        ways: reply.deskWays,
        periods: reply.periods.map((p) => ({ id: p.id, kind: p.kind, state: p.state, amount: Number(p.amount), startsAt: p.startsAt, endsAt: p.endsAt, attemptId: p.attemptId })),
      } satisfies MoneyPanel;
    },
    act: async (id, input) => {
      const { data } = await send<{ data: { offered?: boolean; refunded: boolean | null } }>("/api/v1/payments/memberships/action", "POST", { id, ...input });
      return { offered: data.offered === true, refunded: data.refunded };
    },
    giveBack: async (attemptId, amount, key) => {
      const { data } = await send<{ data: { refund: { state: string } } }>("/api/v1/payments/refunds", "POST", { attemptId, amount: amount.toFixed(2), reason: "requested_by_customer", note: null, key: key.padEnd(16, "x").slice(0, 64) });
      return data.refund.state !== "failed" && data.refund.state !== "cancelled";
    },
    payments: () => ({ on: config.payments?.on ?? false, online: config.payments?.online ?? false, services: Object.keys(config.addOns ?? {}).filter((k) => k.startsWith("payments-")).map((k) => k.slice("payments-".length)) }),
    readiness: async () => {
      interface Sold { settings: { connectionId: string; appKey: string; membersTable: string; enabled: boolean; trialsOn: boolean } }
      const connection = await transport.connection();
      try {
        const [{ data: texts }, { data: sold }] = await Promise.all([
          transport.get<{ data: { kinds: { kind: LegalKind; published: string | null }[] } }>(`/api/v1/legal/apps/${APP_KEY}`),
          transport.get<{ data: { tables: Sold[] } }>("/api/v1/payments/memberships"),
        ]);
        const ours = sold.tables.map((t) => t.settings).find((s) => s.connectionId === connection && s.appKey === APP_KEY && s.enabled);
        return {
          legal: texts.kinds.map((k) => ({ kind: k.kind, published: k.published !== null })),
          selling: ours !== undefined,
          trials: ours?.trialsOn === true,
        };
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    reach: async () => {
      try {
        const [api, { data: mail }] = await Promise.all([
          transport.get<{ enabled: boolean; registered: boolean }>("/api/v1/public-api"),
          transport.get<{ data: { configured: boolean; publicOrigin: string | null } }>("/api/v1/settings/email"),
        ]);
        return { open: api.enabled && api.registered, address: mail.publicOrigin, mails: mail.configured };
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    adminLanguage: async () => {
      try {
        return (await transport.get<{ data: { locale: string | null } }>("/api/v1/settings/defaults")).data.locale;
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    weekly: async () => {
      try {
        const { data } = await transport.get<{ data: { postalAddress: string | null; senders: { address: string }[] } }>("/api/v1/email/marketing");
        const from = data.senders[0]?.address ?? null;
        // It looks the domain up each time, so many times a minute: past them, only what is known here counts.
        const refused = from === null ? [] : await send<{ data: { refusals: string[] } }>("/api/v1/email/marketing/check", "POST", { address: from }).then(
          (said) => said.data.refusals,
          (error: unknown) => {
            if ((error as { status?: number }).status !== 429) throw error;
            return data.postalAddress === null ? ["no-postal-address"] : [];
          },
        );
        const lacks = refused.map((why): WeeklyLack => (why === "no-postal-address" ? "postal" : why === "free-mail-from" ? "free" : why === "no-public-address" ? "address" : "domain"));
        return { postal: data.postalAddress, from, lacks: from === null ? ["sender"] : [...new Set(lacks)] };
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    setPostal: async (address) => {
      await send("/api/v1/privacy/postal-address", "PUT", { postalAddress: address.trim() === "" ? null : address.trim() });
    },
    sample: async () => {
      const said = await transport.get<{ loaded?: boolean; total?: number }>(sampleAt);
      // The sample is over two thousand rows; somebody trying out payments makes a handful.
      return { loaded: said.loaded === true, trial: said.loaded === true && (said.total ?? 0) < 300 };
    },
    setSample: async (on) => {
      if (!on) return void (await send(`${sampleAt}/remove`, "POST", { keepChanged: true }));
      await send(sampleAt, "POST", {});
      for (let i = 0; i < 150; i += 1) {
        if ((await transport.get<{ loaded?: boolean }>(sampleAt)).loaded === true) return;
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("the sample is still being added");
    },
    staff: async () => {
      interface Account extends Colleague { roles: { slug: string }[] }
      const all: Account[] = [];
      try {
        for (let cursor: string | null = ""; cursor !== null; ) {
          const page: { users: Account[]; nextCursor: string | null } = await transport.get(`/api/v1/users?status=active&limit=${String(PAGE)}${cursor === "" ? "" : `&cursor=${encodeURIComponent(cursor)}`}`);
          all.push(...page.users);
          cursor = page.nextCursor;
        }
      } catch (error) {
        if ((error as { status?: number }).status === 403) return [];
        throw error;
      }
      return all.filter((u) => u.roles.some((r) => OPENS.has(r.slug))).map(({ id, name, email }) => ({ id, name, email }));
    },
    signOut: async () => {
      await send("/api/v1/auth/logout", "POST").catch(() => undefined);
      // The whole window, when Adminium frames the page: signing out ends that page's sign-in too.
      (window.top ?? window).location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    },
  };
}
