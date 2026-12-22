/**
 * Once a minute while the page is in front, and when it comes to the front again after a while. A hidden page asks nothing,
 * and one that was told to wait waits.
 */
import { useEffect, useRef } from "react";

import { Refused } from "../../../../data/core/port.ts";

const EVERY = 60_000;
export function useMinute(ask: () => Promise<unknown>, on = true): void {
  const call = useRef(ask);
  call.current = ask;
  useEffect(() => {
    if (!on) return;
    let last = Date.now();
    let quietUntil = 0;
    const tick = () => {
      if (document.visibilityState === "hidden" || Date.now() < quietUntil || Date.now() - last < EVERY - 500) return;
      last = Date.now();
      call.current().catch((error: unknown) => {
        if (error instanceof Refused && error.status === 429) quietUntil = Date.now() + (error.retryAfter ?? 60) * 1000;
      });
    };
    const id = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [on]);
}
