/** "Mark all as seen": from now on only what comes later is new. The visits themselves are counted when the app starts (`core/visit.ts`). */
import type { MemberPort } from "../core/port.ts";

export const seenNow = (port: MemberPort, me: string): Promise<unknown> => port.change("me", me, { seen_before: new Date(port.now()).toISOString() });
