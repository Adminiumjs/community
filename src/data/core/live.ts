/** The member's port on a live install: Adminium's public client on the community's browser key, as the signed-in person. */
import { PublicApiError, pictureUrl, type PublicClient, type PublicConfig } from "@adminiumjs/public-client";

import MOST from "./door-pages.json" with { type: "json" };
import PICTURES from "./door-pictures.json" with { type: "json" };
import DOORS from "./doors.json" with { type: "json" };
import { Refused, type Door, type LegalKind, type LegalShelf, type MemberPort } from "./port.ts";
import { hurried } from "./pace.ts";
import type { Raw } from "./raw.ts";
import { codeOf, idOf, type Row } from "./rows.ts";
import { Shots } from "./shots.ts";

const PAGE = 20;
/** Adminium counts how often a list is read in a minute: a long one goes on after the wait it names. */
const LONGEST_WAIT_S = 60;
const pause = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

interface Feed { data: { link: string | null } }
const said = (error: unknown): never => {
  if (error instanceof PublicApiError) {
    const wait = (error as { retryAfterSeconds?: number | null }).retryAfterSeconds;
    if (error.status === 429) hurried(wait);
    throw new Refused(error.status, error.code, error.message, (error as { params?: Record<string, unknown> }).params ?? {}, wait ?? null, error);
  }
  throw error;
};

export function livePort(client: PublicClient, raw: Raw, config: PublicConfig, clock: { zone: string; currency: string; offsetMs: number; baseUrl: string }): MemberPort {
  const ref = (door: Door): string => DOORS[door];
  const shots = new Shots((door, column, ids) => client.pictureLinks(door, column, ids).catch(said));
  /** The most rows a page of this door can hold, one of them being the one that says there is more. */
  const longest = (door: Door): number => ((MOST as Record<string, number>)[door] ?? PAGE + 1) - 1;
  const page: MemberPort["page"] = async (door, { offset = 0, limit: asked = PAGE, where, search } = {}) => {
    // A door that gives one row gives one: nothing can be asked besides.
    const limit = Math.max(1, Math.min(asked, longest(door)));
    const only = Object.entries(where ?? {}).map(([column, value]) => (typeof value === "string" ? { column, op: "eq" as const, value } : { column, op: "in" as const, value: [...value] }));
    const words = search?.trim() ?? "";
    // One more than asked says whether there is more: nothing is counted.
    const { data } = await client.list<Row>(ref(door), { limit: Math.min(limit + 1, longest(door) + 1), offset, ...(only.length === 0 ? {} : { where: { and: only } }), ...(words === "" ? {} : { q: words }) }).catch((error: unknown) => {
      // Somebody who may see no space at all is refused the list, where others get a shorter one: to a page both are "nothing here".
      if (error instanceof PublicApiError && error.code === "PUBLIC_NOT_HOLDING") return { data: [] as Row[] };
      return said(error);
    });
    return { rows: data.slice(0, limit), more: data.length > limit };
  };
  /** What is sold is asked in the currency of the community's settings. Where Adminium names another, the team is asked which is right, and nothing is sold until then. */
  const oneCurrency = async (): Promise<boolean> => {
    const own = codeOf(config.currency);
    return own === null || own === (codeOf((await page("settings", { limit: 1 })).rows[0]?.["currency"]) ?? own);
  };
  const port: MemberPort = {
    source: "live",
    now: () => Date.now() + clock.offsetMs,
    zone: clock.zone,
    currency: clock.currency,
    page,
    all: async (door) => {
      const out: Row[] = [];
      for (;;) {
        try {
          const got = await page(door, { offset: out.length, limit: longest(door) });
          out.push(...got.rows);
          if (!got.more) return out;
        } catch (error) {
          // Half a list would make strangers of the other half. The first page says no like any other call.
          if (out.length === 0 || !(error instanceof Refused) || error.status !== 429) throw error;
          await pause(Math.min(error.retryAfter ?? LONGEST_WAIT_S, LONGEST_WAIT_S));
        }
      }
    },
    one: (door, id) =>
      client.get<Row>(ref(door), id).catch((error: unknown) => {
        if (error instanceof PublicApiError && (error.status === 404 || error.status === 403)) return null;
        return said(error);
      }),
    make: async (door, values, children) => {
      if (children === undefined) return client.create<Row>(ref(door), values).catch(said);
      const tree = Object.fromEntries(Object.entries(children).map(([name, rows]) => [name, rows.map((v) => ({ values: v }))]));
      return (await client.createTree<Row>(ref(door), { values, children: tree }).catch(said)).data;
    },
    change: (door, id, values) => client.update<Row>(ref(door), id, values).catch(said),
    shot: async (door, id, column, { n = 0, file, small = false, anew = false } = {}) => {
      if ((PICTURES as Record<string, string[]>)[ref(door)]?.includes(column) === true) return shots.of(ref(door), column, id, n, small, anew);
      return port.file(door, id, column, file);
    },
    file: async (door, id, column, file) => URL.createObjectURL(await raw.bytes(`/public/files/${ref(door)}/${encodeURIComponent(id)}/${column}${file === undefined ? "" : `?file=${encodeURIComponent(file)}`}`)),
    film: async (itemId, column) => {
      const film = await client.mediaLink(ref("library_items"), itemId, column).catch(said);
      if (film.url === null) throw new Refused(409, "FILM_NOT_READY", "the film is still being made");
      return film.url;
    },
    upload: async (door, column, file, name) => (await client.upload(ref(door), column, file, name).catch(said)).id,
    picture: (door, row, column) => pictureUrl(clock.baseUrl, config, ref(door), idOf(row["id"]) ?? "", column, row[column]),

    signedIn: () => client.isClaimed(),
    sendLink: async (email, language) => {
      const to = email.trim();
      // Somebody new gets their person first; asked too often, the link is asked for all the same.
      await client.create(ref("sign_ups"), { email: to, language }).catch((error: unknown) => {
        if (!(error instanceof PublicApiError)) throw error;
      });
      await client.requestLink({ email: to, lang: language }).catch(said);
    },
    enter: async (how, keep) => {
      const remember = keep ? { remember: true } : {};
      if ("token" in how) return (await client.openLink(how.token, remember).catch(said)) !== false;
      return (await client.verifyLinkCode({ email: how.email.trim(), code: how.code.replace(/\s/g, ""), ...remember }).catch(said)).ok;
    },
    signOut: (everywhere) => (everywhere ? client.signOutEverywhere() : client.signOut()),
    stay: () => client.keepAlive().catch(said),
    devices: () => client.devices().catch(said),
    endDevice: (id) => client.endDevice(id).catch(said),
    download: async () => (await client.downloadMyData().catch(said)).blob,
    forget: async (posts) => {
      await client.forgetMe({ choice: posts }).catch(said);
    },
    calendar: {
      link: async () => (await raw.json<Feed>("GET", "/public/calendar-feed")).data.link,
      renew: async () => (await raw.json<Feed>("POST", "/public/calendar-feed/renew")).data.link,
      stop: async () => {
        await raw.json<Feed>("DELETE", "/public/calendar-feed");
      },
    },
    memberships: {
      ...client.memberships,
      available: async (options) => {
        const [selling, one] = await Promise.all([client.memberships.available(options), oneCurrency()]);
        return one ? selling : { ...selling, ways: { ...selling.ways, provider: false, link: false, trial: false } };
      },
      start: async (what) => {
        if (!(await oneCurrency())) throw new Refused(409, "PUBLIC_MEMBERSHIP_REFUSED", "Two currencies are set: nothing is sold until one is chosen.");
        return client.memberships.start(what);
      },
    },
    payments: client.payments,
    texts: client.texts,
    legal: async (): Promise<LegalShelf> => {
      const { texts, version } = await client.legal();
      const kept = Object.entries(texts).filter(([, t]) => t !== undefined && t.body.trim() !== "");
      return { version: version === null ? null : String(version), texts: Object.fromEntries(kept.map(([kind, t]) => [kind as LegalKind, { body: t!.body, language: t!.language ?? null }])) };
    },
  };
  return port;
}
