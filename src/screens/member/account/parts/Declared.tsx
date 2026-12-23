/**
 * They withdrew, and the payment service could not be asked to end it. What they were told that day holds: the sum stands here
 * until it has ended. Nobody has to press again. The page asks Adminium once more by itself, as long as it would give the same
 * sum; on a later day it would be less, so then the team ends it.
 */
import { useEffect, useRef } from "react";

import { Note } from "../../../../components/States.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import type { Held } from "../../../../data/join/membership.ts";
import { sameSumNow } from "../../../../data/join/withdraw.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { refreshMe } from "../../../../state/app.ts";

export function Declared({ port, held, onDone }: { port: MemberPort; held: Held; onDone: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const asked = useRef(false);
  const { mine, declared } = held;
  useEffect(() => {
    if (asked.current || !sameSumNow(held, port.now())) return;
    asked.current = true;
    port.memberships.withdraw(mine.id).then(async () => {
      await refreshMe();
      onDone();
    }, () => undefined);
  }, [held, mine.id, port, onDone]);
  if (declared === null || mine.status === "ended") return null;
  if (declared.late) return <Note icon="info" title={t("jn.declaredLate", { day: f.day(declared.at) })}>{t("jn.declaredLateSub")}</Note>;
  return (
    <Note tone="warn" icon="clock" title={t("jn.declaredOn", { level: held.name, day: f.day(declared.at) })}>
      {declared.sum === null ? t("jn.declaredBack") : declared.sum > 0 ? t("jn.withdrawnSum", { price: f.money(declared.sum) }) : t("jn.withdrawnNothing")} {t("jn.declaredSub")}
    </Note>
  );
}
