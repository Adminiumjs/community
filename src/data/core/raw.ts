/** The one call the public client has no method for: a file out of a column that holds a list of them. */
import type { PublicClient } from "@adminiumjs/public-client";

import { Refused } from "./port.ts";

export interface Raw {
  bytes(path: string): Promise<Blob>;
}
export function rawCalls(options: { baseUrl: string; publishableKey: string; client: Pick<PublicClient, "session">; fetch?: typeof fetch }): Raw {
  const go = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl.replace(/\/+$/, "");
  return {
    bytes: async (path) => {
      const session = options.client.session();
      const res = await go(`${base}/api/v1${path}`, { headers: { authorization: `Bearer ${options.publishableKey}`, ...(session === null ? {} : { "x-adminium-public-session": session.token }) } });
      if (res.ok) return res.blob();
      const error = ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null)?.error;
      throw new Refused(res.status, error?.code ?? "PUBLIC_ERROR", error?.message ?? res.statusText);
    },
  };
}
