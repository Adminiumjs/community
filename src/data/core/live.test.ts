/** What the live port asks Adminium for: the pages' lists, a door that waits, and the calls the client has no method for. */
import { PublicApiError, type PublicClient, type PublicConfig } from "@adminiumjs/public-client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { livePort } from "./live.ts";
import { rawCalls } from "./raw.ts";

type Asked = { limit: number; offset: number; where?: unknown; q?: string };
function port(list: (ref: string, asked: Asked) => unknown[], fetch = vi.fn()) {
  const asked: Asked[] = [];
  const client = {
    list: async (ref: string, options: Asked) => {
      asked.push(options);
      return { data: list(ref, options) };
    },
    session: () => ({ token: "session" }),
    mediaLink: async (_ref: string, id: string) => (id === "1" ? { kind: "file", url: "https://a.example/film" } : { kind: "provider", state: "processing", url: null }),
  } as unknown as PublicClient;
  const raw = rawCalls({ baseUrl: "https://a.example/", publishableKey: "key", client, fetch: fetch as never });
  return { asked, port: livePort(client, raw, {} as PublicConfig, { zone: "UTC", currency: "EUR", offsetMs: 0, baseUrl: "https://a.example" }) };
}
const rows = (total: number) => (_: string, { limit, offset }: Asked) => Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_x, i) => ({ id: offset + i }));

afterEach(() => vi.useRealTimers());

describe("the live port", () => {
  it("reads a list to its end in the longest pages its door gives, and never asks for more than that", async () => {
    const { port: p, asked } = port(rows(1234));
    expect(new Set((await p.all("cards")).map((r) => r["id"])).size).toBe(1234);
    expect(asked).toHaveLength(13);
    expect(Math.max(...asked.map((a) => a.limit))).toBe(100);
    expect((await p.page("feed", { limit: 500 })).rows).toHaveLength(49);
    expect(asked.at(-1)!.limit).toBe(50);
    expect((await p.page("next_open", { limit: 1 })).rows).toHaveLength(1);
    expect(asked.at(-1)!.limit).toBe(1);
  });
  it("goes on after the wait when a long list is read too fast, and half of it is never the whole", async () => {
    vi.useFakeTimers();
    const refusal = (status: number) => Object.assign(Object.create(PublicApiError.prototype) as object, { status, code: "RATE_LIMITED", message: "", retryAfterSeconds: 7 });
    let n = 0;
    const slow = port((ref, a) => {
      n += 1;
      if (n === 2) throw refusal(429);
      return rows(150)(ref, a);
    });
    const whole = slow.port.all("cards");
    await vi.advanceTimersByTimeAsync(7000);
    expect(await whole).toHaveLength(150);
    n = 0;
    const broken = port((ref, a) => {
      n += 1;
      if (n === 2) throw refusal(500);
      return rows(150)(ref, a);
    });
    await expect(broken.port.all("cards")).rejects.toMatchObject({ status: 500 });
  });
  it("asks for rows with a value, and for words", async () => {
    const { port: p, asked } = port(rows(1));
    await p.page("feed", { where: { space_id: "7" }, search: "  ink " });
    expect(asked[0]).toMatchObject({ where: { and: [{ column: "space_id", op: "eq", value: "7" }] }, q: "ink" });
    await p.page("feed");
    expect(Object.keys(asked[1]!).sort()).toEqual(["limit", "offset"]);
  });
  it("asks nothing of a door that waits", async () => {
    const { port: p, asked } = port(rows(1));
    await expect(p.page("comments")).rejects.toMatchObject({ status: 404 });
    expect(asked).toEqual([]);
  });
  it("hands out the calendar's link, and a film's address once there is one", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ data: { link: "https://a.example/me.ics" } })));
    const { port: p } = port(rows(0), fetch);
    expect(await p.calendar.link()).toBe("https://a.example/me.ics");
    await p.calendar.renew();
    await p.calendar.stop();
    expect(fetch.mock.calls.map(([url, init]) => `${String(init.method)} ${url}`)).toEqual(["GET https://a.example/api/v1/public/calendar-feed", "POST https://a.example/api/v1/public/calendar-feed/renew", "DELETE https://a.example/api/v1/public/calendar-feed"]);
    expect(fetch.mock.calls[0]![1].headers).toMatchObject({ "x-adminium-public-session": "session" });
    expect(await p.film("1", "film")).toBe("https://a.example/film");
    await expect(p.film("2", "film")).rejects.toMatchObject({ code: "FILM_NOT_READY" });
  });
});
