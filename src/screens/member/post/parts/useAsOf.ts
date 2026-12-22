/** What stands on a page when a look again fails: from when it is, if only the line broke; nothing any more, if they were shut out. */
import { useCallback, useRef, useState } from "react";

import type { MemberPort } from "../../../../data/core/port.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { refreshMe } from "../../../../state/app.ts";

export function useAsOf(port: MemberPort): { asOf: number | null; good: () => void; bad: (error: unknown) => /** What is shown must go. */ boolean } {
  const last = useRef(port.now());
  const [asOf, setAsOf] = useState<number | null>(null);
  const good = useCallback(() => {
    last.current = port.now();
    setAsOf(null);
  }, [port]);
  const bad = useCallback((error: unknown) => {
    const { kind } = troubleOf(error, port.now());
    if (kind === "offline") setAsOf(last.current);
    if (kind !== "signin" && kind !== "shut") return false;
    // Signed out, banned, or a level ended: the frame asks who they are now, and shows what is theirs.
    void refreshMe();
    return true;
  }, [port]);
  return { asOf, good, bad };
}
