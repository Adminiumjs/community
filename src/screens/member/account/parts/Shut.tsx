/**
 * The membership of somebody who is not in any more: what it was, when it ends, what comes back, and how to object. Nothing here
 * starts it again: it would be paid for and open nothing. Ending it and withdrawing from it stay theirs, as with any contract.
 */
import { useState } from "react";

import { Loading, Note } from "../../../../components/States.tsx";
import { Btn } from "../../../../components/ui.tsx";
import type { Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { goesOn, lastDay, mayRunOn, type Held } from "../../../../data/join/membership.ts";
import { giveBack, mayWithdraw } from "../../../../data/join/withdraw.ts";
import { readMine } from "../../../../data/order/mine.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { CancelSheet } from "./CancelSheet.tsx";
import { Part } from "./You.tsx";

export function Shut({ port, me, held, open, onWithdraw, onDone }: { port: MemberPort; me: Me; /** What runs, or ended last. */ held: Held | undefined; /** A payment page nobody finished. */ open: Held | undefined; onWithdraw: () => void; onDone: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [cancelling, setCancelling] = useState(false);
  const banned = me.standing === "banned";
  const read = useAsync(async () => (banned ? ((await readMine(port)).find((d) => d.kind === "decision" && d.state === "banned") ?? null) : null), [port, banned]);
  const mine = held?.mine;
  const day = mine?.endsAt == null ? null : f.day(lastDay(mine.endsAt, port.zone));
  const waits = held !== undefined && held.declared !== null && !held.declared.late;
  const until = held === undefined ? null : mayWithdraw(held);
  const back = held === undefined || until === null ? null : giveBack(held.mine, held.periods, held.earlyStart, port.now());
  const decision = read.status === "ready" ? read.value : null;
  const { money } = decision ?? { money: null };
  return (
    <>
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h1" dir="auto">{held?.name ?? t("jn.noneRuns")}</h1>
        {held === undefined ? null : <p className="jn-lead">{t("jn.shutNothing")}</p>}
      </div>
      {held === undefined || mine === undefined ? null : (
        <section className="yellow col" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 24 }}>{mine.status === "ended" ? t("jn.outEnded", { level: held.name, day: day ?? "" }) : day !== null ? t(goesOn(mine, mine.endsAt) ? "jn.goesOn" : mayRunOn(held) ? "jn.endsOn" : "jn.outEnds", { level: held.name, day }) : t("jn.shutRuns", { level: held.name })}</h2>
          {mayRunOn(held) ? <p className="jn-lead">{t("jn.mayRunOn")}</p> : null}
          {day !== null || mine.renewsAt === null ? null : <p className="jn-lead">{rich("jn.nextPayment", { price: f.money(held.nextPrice), day: f.day(mine.renewsAt) })}</p>}
          {mine.actions.includes("cancel") && !waits ? <><p>{t("jn.shutCancel")}</p><div className="row" style={{ marginTop: 8 }}><Btn kind="line" onClick={() => setCancelling(true)}>{t("jn.cancelLevel", { level: held.name })}</Btn></div></> : null}
        </section>
      )}
      {open === undefined ? null : <Note icon="credit-card" title={t("jn.openPage", { level: open.name })}>{t("jn.shutOpen")}</Note>}
      {back === null ? null : (
        <section className="card pad col" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 24 }}>{t("jn.mindUntil", { day: f.day(until!) })}</h2>
          <p className="jn-lead">{back.paid === 0 ? t("jn.nothingToGive") : rich("jn.wouldGet", { price: f.money(back.back) })}</p>
          <div className="row" style={{ marginTop: 8 }}><Btn onClick={onWithdraw}>{t("jn.withdraw")}</Btn></div>
        </section>
      )}
      {!banned ? <Btn className="start" onClick={() => go("messages")}>{t("nav.writeToTeam")}</Btn> : read.status === "loading" ? <Loading /> : (
        <Part title={t("jn.outDecision")}>
          {money === null ? null : (
            <>
              <p className="jn-lead">{money.settled === "refunded" ? (money.sum === null ? t("jn.shutBackAll") : rich("jn.shutBack", { price: f.money(money.sum) })) : money.settled === "kept" ? t("jn.shutKept") : t("jn.shutOpenMoney")}</p>
              {money.why === null ? null : <p>{t("jn.wrote")} <q dir="auto">{money.why}</q></p>}
            </>
          )}
          <p>{decision?.objectUntil == null ? t("jn.outDecisionSub") : t("jn.shutObject", { day: f.dayYear(decision.objectUntil) })}</p>
          <Btn className="start" onClick={() => go("decisions")}>{t("nav.decisions")}</Btn>
        </Part>
      )}
      {cancelling && held !== undefined && mine?.actions.includes("cancel") ? <CancelSheet port={port} community={null} held={held} onClose={() => setCancelling(false)} onDone={() => { setCancelling(false); onDone(); }} /> : null}
    </>
  );
}
