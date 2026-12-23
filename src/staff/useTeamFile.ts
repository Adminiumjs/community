/** A picture behind the team's own sign-in, by its file's id; null while it is read, and where there is none. */
import { useEffect, useState } from "react";

import type { TeamPort } from "./port.ts";

export function useTeamFile(port: TeamPort | null, id: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (port === null || id === null) return;
    let live = true;
    let made: string | null = null;
    const drop = (address: string) => address.startsWith("blob:") && URL.revokeObjectURL(address);
    port.file(id).then(
      (address) => {
        if (live) setUrl((made = address));
        else drop(address);
      },
      () => undefined,
    );
    return () => {
      live = false;
      if (made !== null) drop(made);
    };
  }, [port, id]);
  return url;
}
