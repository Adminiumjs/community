/** Somebody who types for an hour is still here, though the page asks Adminium for nothing: said now and then, only while they do. */
import { useEffect } from "react";

import type { MemberPort } from "../data/core/port.ts";

export const STAY_EVERY = 10 * 60_000;
export function useStay(port: MemberPort | null, signedIn: boolean): void {
  useEffect(() => {
    if (port === null || !signedIn) return;
    let used = false;
    const use = () => {
      used = true;
    };
    const id = setInterval(() => {
      if (!used) return;
      used = false;
      void port.stay().catch(() => undefined);
    }, STAY_EVERY);
    for (const kind of ["keydown", "pointerdown"]) window.addEventListener(kind, use, { passive: true });
    return () => {
      clearInterval(id);
      for (const kind of ["keydown", "pointerdown"]) window.removeEventListener(kind, use);
    };
  }, [port, signedIn]);
}
