/** A sign-in that ran out: renewed unseen where the device is remembered, said once where it is not, and never mistaken for a "gone". */
import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it, vi } from "vitest";

import { Refused } from "./port.ts";
import { rawCalls } from "./raw.ts";
import { staysIn } from "./stays-in.ts";

const refusal = (status: number, code = "PUBLIC_REF_NOT_FOUND") => Object.assign(Object.create(PublicApiError.prototype) as object, { status, code, message: "" });
/** An Adminium that knows one token, and a browser that may be remembered. */
function here({ remembered = false, reaches = true } = {}) {
  let session: { token: string; level: "verified"; expiresAt: number } | null = { token: "one", level: "verified", expiresAt: Date.now() + 9e6 };
  const state = { valid: "one", looks: 0, reaches };
  const asks = () => {
    if (session?.token !== state.valid) throw refusal(404);
  };
  const client = {
    session: () => session,
    adoptSession: (next: typeof session) => void (session = next),
    keepAlive: async () => {
      state.looks += 1;
      if (!state.reaches) throw refusal(0, "PUBLIC_NETWORK_UNAVAILABLE");
      if (session !== null && session.token !== state.valid) throw refusal(401, "PUBLIC_SESSION_REQUIRED");
    },
    resume: async () => {
      if (session !== null && session.expiresAt > Date.now()) return true;
      if (!remembered) return false;
      session = { token: "two", level: "verified", expiresAt: Date.now() + 9e6 };
      state.valid = "two";
      return true;
    },
    signOut: async () => {
      session = null;
      throw refusal(401);
    },
    signOutEverywhere: async () => void (session = null),
    forgetMe: async () => undefined,
    openLink: async () => {
      session = { token: "new", level: "verified", expiresAt: Date.now() + 9e6 };
      state.valid = "new";
    },
    verifyLinkCode: async () => ({ ok: true }),
    list: vi.fn(async () => {
      asks();
      return { data: [{ id: 1 }] };
    }),
    get: vi.fn(async (_ref: string, id: unknown) => {
      asks();
      if (id === "missing") throw refusal(404);
      return { id };
    }),
    memberships: { mine: async () => (asks(), { memberships: [] }) },
    payments: {},
  } as unknown as PublicClient;
  const out = vi.fn();
  const fetch = vi.fn(async (_url: string, init: RequestInit) => ((init.headers as Record<string, string>)["x-adminium-public-session"] === state.valid ? new Response(JSON.stringify({ data: 1 })) : new Response(JSON.stringify({ error: { code: "PUBLIC_REF_NOT_FOUND" } }), { status: 404 })));
  const held = staysIn(client, rawCalls({ baseUrl: "https://a.example", publishableKey: "k", client, fetch: fetch as never }), out);
  return { ...held, bare: client, state, out };
}

describe("a sign-in that ran out", () => {
  it("is renewed on a remembered device, once for all calls that failed together, and each gets its answer", async () => {
    const { client, raw, state, out } = here({ remembered: true });
    state.valid = "gone";
    const [list, one, mine, json] = await Promise.all([client.list("feed"), client.get("post", "7"), client.memberships.mine(), raw.json("GET", "/public/calendar-feed")]);
    expect([list.data, one, mine, json]).toEqual([[{ id: 1 }], { id: "7" }, { memberships: [] }, { data: 1 }]);
    expect(state.looks).toBe(1);
    expect(out).not.toHaveBeenCalled();
  });
  it("is said where nobody asked to be remembered, and the call is refused as signed out", async () => {
    const { client, state, out } = here();
    state.valid = "gone";
    await expect(client.get("post", "7")).rejects.toMatchObject({ status: 401 });
    expect(out).toHaveBeenCalledTimes(1);
    expect(client.session()).toBeNull();
  });
  it("leaves a no that is a no, and a line that broke", async () => {
    const { client, state, out } = here();
    await expect(client.get("post", "missing")).rejects.toMatchObject({ status: 404 });
    Object.assign(state, { reaches: false, valid: "gone" });
    await expect(client.list("feed")).rejects.toMatchObject({ status: 404 });
    expect(client.session()).not.toBeNull();
    expect(out).not.toHaveBeenCalled();
  });
  it("says nothing to somebody who signs out, and is there again for whoever signs in next", async () => {
    const { client, state, out } = here();
    state.valid = "gone";
    const late = client.list("feed");
    await client.signOutEverywhere();
    await expect(late).rejects.toBeInstanceOf(Refused);
    expect(out).not.toHaveBeenCalled();
    await client.openLink("token");
    expect((await client.list("feed")).data).toHaveLength(1);
    state.valid = "gone";
    await expect(client.list("feed")).rejects.toMatchObject({ status: 401 });
    expect(out).toHaveBeenCalledTimes(1);
  });
  it("asks nothing more for a visitor", async () => {
    const { client, state } = here();
    await client.signOutEverywhere();
    await expect(client.list("feed")).rejects.toMatchObject({ status: 404 });
    expect(state.looks).toBe(0);
  });
});
