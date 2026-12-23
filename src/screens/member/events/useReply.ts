/** "I'm coming", and back, or onto the waiting list. The last place may go while somebody looks: then the page says so. */
import { useCallback, useEffect, useState } from "react";

import type { Me } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import type { Row } from "../../../data/core/rows.ts";
import { readReplies, reply, type Answer, type Replies } from "../../../data/talk/events.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { say } from "../../../state/app.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";

export interface Coming {
  /** Null until it is known. */
  is: (eventId: string) => boolean | null;
  /** On the waiting list of it. */
  waits: (eventId: string) => boolean;
  set: (event: Row, answer: Answer) => void;
  busy: string | null;
}
export function useReply(port: MemberPort, me: Me | null, onDone: () => void): Coming {
  const { t } = useI18n();
  const words = useTrouble();
  const [replies, setReplies] = useState<Replies | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const read = useCallback(() => readReplies(port).then(setReplies, () => undefined), [port]);
  useEffect(() => void read(), [read]);
  return {
    is: (id) => (replies === null ? null : replies.get(id)?.answer === "coming"),
    waits: (id) => replies?.get(id)?.answer === "waiting",
    busy,
    set: (event, answer) => {
      if (busy !== null || me?.standing !== "active") return;
      setBusy(String(event["id"]));
      reply(port, event, answer)
        .then((how) => { if (how === "full") say(t("ev.justFull")); }, (error: unknown) => say(words(troubleOf(error, port.now()))))
        .then(read).then(onDone).finally(() => setBusy(null));
    },
  };
}
