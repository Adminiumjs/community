/** What a page says of an e-mail: that it went, that it is on its way, or nothing at all where there is none. */
import { useEffect, useState } from "react";

import type { MemberPort } from "../../../../data/core/port.ts";
import { mailed, readContractMails, type Held, type ContractMail } from "../../../../data/join/membership.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";

/** So often the page looks again after a press; then it leaves it as it is. */
export const ASKS = { every: 2500, times: 6 };
const COMING: Partial<Record<MessageKey, MessageKey>> = { "jn.termsMailed": "jn.termsCome", "jn.mailedThis": "jn.mailComes" };

export function Mailed({ port, held, kind, since = null, says }: { port: MemberPort; held: Pick<Held, "rowId" | "mails">; kind: ContractMail; /** Only one written since then counts. */ since?: string | null; /** Once it went. */ says: "jn.termsMailed" | "jn.mailedThis" }) {
  const { t } = useI18n();
  const [mails, setMails] = useState(held.mails);
  const [asked, setAsked] = useState(0);
  const is = mailed(mails, kind, held.rowId, since);
  useEffect(() => {
    if (is === "sent" || asked >= ASKS.times || held.rowId === null || port.source !== "live") return;
    let here = true;
    const id = setTimeout(() => {
      void readContractMails(port).catch(() => mails).then((now) => {
        if (!here) return;
        setMails(now);
        setAsked(asked + 1);
      });
    }, ASKS.every);
    return () => {
      here = false;
      clearTimeout(id);
    };
  }, [is, asked, held.rowId, port]);
  return is === null ? null : <span role="status">{t(is === "sent" ? says : COMING[says]!)}</span>;
}
