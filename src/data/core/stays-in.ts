/**
 * A sign-in that ran out. Adminium ends one that nobody used for half an hour, and from then on answers like to a stranger: "no
 * such thing". So a no is looked at once more. Whoever asked to stay signed in on this device is signed in again and never
 * notices; anybody else hears that they are out, and is not told that their own community is gone.
 */
import type { PublicClient } from "@adminiumjs/public-client";

import { Refused } from "./port.ts";
import type { Raw } from "./raw.ts";

type Work = (...args: never[]) => Promise<unknown>;
/** What a person calls while signed in. What signs them in or out is not among it. */
const CALLS = ["list", "get", "create", "createTree", "update", "upload", "mediaLink", "downloadMyData", "keepAlive", "devices", "endDevice"] as const;
const statusOf = (error: unknown): unknown => (error as { status?: unknown } | null)?.status;

/** The same client and calls, which look after the sign-in. `out` is called once it is over, unless the person ended it here. */
export function staysIn(client: PublicClient, raw: Raw, out: () => void): { client: PublicClient; raw: Raw } {
  let leaving = false;
  let looking: Promise<"in" | "renewed" | "out"> | null = null;

  const look = async (): Promise<"in" | "renewed" | "out"> => {
    try {
      await client.keepAlive();
      return "in";
    } catch (error) {
      // No answer, or too many asked: nothing is known, and the first answer stands.
      if (statusOf(error) !== 401) return "in";
    }
    const held = client.session();
    // The client goes by the end it was told at the start; the server says it is over.
    if (held !== null) client.adoptSession({ ...held, expiresAt: 0 });
    try {
      if (await client.resume()) return "renewed";
    } catch {
      return "in";
    }
    await client.signOut().catch(() => undefined);
    return "out";
  };
  const guard = async <T>(work: () => Promise<T>): Promise<T> => {
    const used = client.session()?.token;
    try {
      return await work();
    } catch (error) {
      if (used === undefined || (statusOf(error) !== 404 && statusOf(error) !== 401)) throw error;
      let found: "in" | "renewed" | "out" = "out";
      // Several calls that fail together look once, and one that comes late finds the new sign-in.
      if (client.session()?.token === used) {
        looking ??= look().finally(() => {
          looking = null;
        });
        found = await looking;
      }
      const held = client.session()?.token;
      // Refused is not done: asking again does nothing twice.
      if (held !== undefined && held !== used) return work();
      if (found === "in" && held !== undefined) throw error;
      if (!leaving) out();
      throw new Refused(401, "PUBLIC_SESSION_REQUIRED", "signed out", {}, null, error);
    }
  };
  const guarded = <T extends object>(whole: T, names: readonly (keyof T)[]): T => {
    const calls = names.filter((name) => typeof whole[name] === "function").map((name) => [name, (...args: never[]) => guard(() => (whole[name] as Work).apply(whole, args))]);
    return { ...whole, ...(Object.fromEntries(calls) as Partial<T>) };
  };
  const all = <T extends object>(whole: T): T => guarded(whole, Object.keys(whole) as (keyof T)[]);
  /** Leaves by their own wish; one that did not work is no leaving. */
  const leaves = <A extends unknown[], T>(work: (...args: A) => Promise<T>) => async (...args: A): Promise<T> => {
    leaving = true;
    try {
      return await work(...args);
    } catch (error) {
      leaving = client.session() === null;
      throw error;
    }
  };
  const enters = <A extends unknown[], T>(work: (...args: A) => Promise<T>) => async (...args: A): Promise<T> => {
    const done = await work(...args);
    if (client.session() !== null) leaving = false;
    return done;
  };
  return {
    client: {
      ...guarded(client, CALLS),
      memberships: all(client.memberships),
      payments: all(client.payments),
      signOut: leaves(client.signOut.bind(client)),
      signOutEverywhere: leaves(client.signOutEverywhere.bind(client)),
      forgetMe: leaves(client.forgetMe.bind(client)),
      openLink: enters(client.openLink.bind(client)) as PublicClient["openLink"],
      verifyLinkCode: enters(client.verifyLinkCode.bind(client)) as PublicClient["verifyLinkCode"],
    },
    raw: all(raw),
  };
}
