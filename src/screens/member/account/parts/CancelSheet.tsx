/** Cancelling, in two presses: the day it ends, and nothing in between to hold anybody back. */
import { Note } from "../../../../components/States.tsx";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn } from "../../../../components/ui.tsx";
import type { Community } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { goesOn, lastDay, type Held } from "../../../../data/join/membership.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { say } from "../../../../state/app.ts";
import { useAct } from "./useAct.ts";

export function CancelSheet({ port, community, held, onClose, onDone }: { port: MemberPort; /** Null: another membership goes on, or they are not in any more. */ community: Community | null; held: Held; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { act, busy, error } = useAct(port);
  const { mine, name } = held;
  // Before anything was paid it ends with the free days, or before it ever begins.
  const at = mine.cancelTakesAt ?? (mine.status === "trialing" ? mine.trialEndsAt : mine.status === "scheduled" ? (mine.startsAt ?? null) : null);
  const day = at === null ? null : f.day(lastDay(at, port.zone));
  // A payment is late: the time that was paid for is over already.
  const over = at !== null && Date.parse(at) <= port.now();
  const nothingYet = mine.status === "trialing" || mine.status === "scheduled";
  const cancel = async () => {
    if (!(await act(() => port.memberships.cancel(mine.id, { locale })))) return;
    if (community === null) say(t("jn.cancelledSay", { level: name }));
    onDone();
  };
  return (
    <Sheet title={t("jn.cancelAsk", { level: name })} onClose={onClose}>
      <p className="jn-say">{day === null ? t("jn.cancelNoDay", { level: name }) : over ? t("jn.cancelNow", { level: name }) : goesOn(mine, at) ? t("jn.goesOn", { level: name, day }) : nothingYet ? t(held.periods.some((p) => p.kind === "fee" && p.state === "paid") ? "jn.cancelFreeFee" : "jn.cancelFree", { level: name, day }) : t("jn.cancelDay", { level: name, day })}</p>
      {mine.cancelGivesBack == null || nothingYet ? null : <p>{t("jn.cancelBack", { sum: f.money(Number(mine.cancelGivesBack.amount)) })}</p>}
      {community === null ? null : <p>{community.freeJoining ? t("jn.afterFree") : t("jn.afterNothing")}</p>}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="col" style={{ gap: 10 }}>
        <Btn kind="primary" large wide busy={busy} onClick={() => void cancel()}>{t("jn.cancelLevel", { level: name })}</Btn>
        <Btn large wide onClick={onClose}>{t("jn.keepIt")}</Btn>
      </div>
    </Sheet>
  );
}
