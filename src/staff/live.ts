/** The team's port on a live install: the person's own Adminium session, so every read and write is held to their rights. */
import { createSessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import type { LegalKind } from "../data/core/port.ts";
import { APP_KEY } from "../surface-nav.ts";
import type { Colleague, Condition, MoneyPanel, Row, RowsQuery, TableAction, TeamMe, TeamPort } from "./port.ts";

/** Adminium's data route answers at most this many rows at once. */
const PAGE = 200;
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
    ...(fetchImpl === undefined ? {} : { fetchImpl }),
  });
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
    currency: () => config.currency ?? "EUR",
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
    create: async (table, values) => keyed((await send<{ data: Row }>(await path(table), "POST", { values })).data),
    update: async (table, id, patch, from) => keyed((await send<{ data: Row }>(`${await path(table)}/${encodeURIComponent(id)}`, "PATCH", { values: patch, ...(from === undefined ? {} : { from }) })).data),
    remove: async (table, id) => {
      await send(`${await path(table)}/${encodeURIComponent(id)}?confirm=true`, "DELETE");
    },
    upload: async (table, column, file, name) => (await transport.upload(file, { filename: name, connectionId: await transport.connection(), table: real(table), column })).file.id,
    file: async (id) => URL.createObjectURL((await transport.bytes(`/api/v1/files/${encodeURIComponent(id)}/content`)).blob),
    money: async (id) => {
      const ask = new URLSearchParams({ connectionId: await transport.connection(), table: await transport.tableId(real("memberships")), memberKey: id });
      interface Reply { membership: { id: string; status: string; cancelAtPeriodEnd: boolean; paidThrough: string | null; endedAt: string | null; graceEndsAt: string | null }; actions: string[]; unused: { amount: string } | null; priceConsent: boolean; priceOffer: { amount: string; acceptedAt: string | null } | null; plans: { key: string; name: string; amount: string }[]; periods: { id: string; state: string; amount: string; periodKey: string | null }[]; deskWays: string[] }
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
      } satisfies MoneyPanel;
    },
    act: async (id, input) => {
      const { data } = await send<{ data: { offered?: boolean; refunded: boolean | null } }>("/api/v1/payments/memberships/action", "POST", { id, ...input });
      return { offered: data.offered === true, refunded: data.refunded };
    },
    payments: () => ({ on: config.payments?.on ?? false, online: config.payments?.online ?? false, services: Object.keys(config.addOns ?? {}).filter((k) => k.startsWith("payments-")).map((k) => k.slice("payments-".length)) }),
    readiness: async () => {
      interface Sold { settings: { connectionId: string; appKey: string; membersTable: string; enabled: boolean } }
      const connection = await transport.connection();
      try {
        const [{ data: texts }, { data: sold }] = await Promise.all([
          transport.get<{ data: { kinds: { kind: LegalKind; published: string | null }[] } }>(`/api/v1/legal/apps/${APP_KEY}`),
          transport.get<{ data: { tables: Sold[] } }>("/api/v1/payments/memberships"),
        ]);
        return {
          legal: texts.kinds.map((k) => ({ kind: k.kind, published: k.published !== null })),
          selling: sold.tables.some(({ settings: s }) => s.connectionId === connection && s.appKey === APP_KEY && s.enabled),
        };
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    sample: async () => ({ loaded: (await transport.get<{ loaded?: boolean }>(sampleAt)).loaded === true }),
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
