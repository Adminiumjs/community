/**
 * Whether somebody is still in, asked again when they come back to the page and every few minutes while it is in view. A page
 * that is only read asks Adminium for nothing, and would go on showing what a ban has taken from them.
 */
import { useEffect } from "react";

import { readMe } from "../data/core/community.ts";
import type { MemberPort } from "../data/core/port.ts";
import { app, refreshMe } from "./app.ts";

export const ASK_EVERY = 5 * 60_000;
const AT_MOST = 30_000;
export function useStillIn(port: MemberPort | null, signedIn: boolean): void {
  useEffect(() => {
    if (port === null || !signedIn) return;
    let last = Date.now();
    const ask = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < AT_MOST) return;
      last = Date.now();
      // No answer is no news: the page stays as it is.
      readMe(port).then((now) => {
        const { me } = app.get();
        if (me !== null && now?.standing !== me.standing) void refreshMe();
      }, () => undefined);
    };
    const id = setInterval(ask, ASK_EVERY);
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("focus", ask);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("focus", ask);
    };
  }, [port, signedIn]);
}
