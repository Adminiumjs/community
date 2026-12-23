/** The calls the public client has no method for: a file out of a column that holds a list of them, and the calendar's link. */
import type { PublicClient } from "@adminiumjs/public-client";

import { hurried } from "./pace.ts";
import { Refused } from "./port.ts";

export interface Raw {
  bytes(path: string): Promise<Blob>;
  json<T>(method: "GET" | "POST" | "DELETE", path: string): Promise<T>;
}
export function rawCalls(options: { baseUrl: string; publishableKey: string; client: Pick<PublicClient, "session">; fetch?: typeof fetch }): Raw {
  const go = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl.replace(/\/+$/, "");
  const ask = async (method: string, path: string): Promise<Response> => {
    const session = options.client.session();
    const res = await go(`${base}/api/v1${path}`, { method, headers: { authorization: `Bearer ${options.publishableKey}`, ...(session === null ? {} : { "x-adminium-public-session": session.token }) } });
    if (res.ok) return res;
    if (res.status === 429) hurried(Number(res.headers.get("retry-after")) || null);
    const error = ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null)?.error;
    throw new Refused(res.status, error?.code ?? "PUBLIC_ERROR", error?.message ?? res.statusText);
  };
  return {
    bytes: async (path) => (await ask("GET", path)).blob(),
    json: async <T,>(method: string, path: string) => (await ask(method, path)).json() as Promise<T>,
  };
}
