/** The head of one's membership and its one yellow panel: what happens next, and by when something can still be done. */
import { useState, type ReactNode } from "react";

import { Note } from "../../../../components/States.tsx";
import { Btn, TextBox } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { writeToTeam } from "../../../../data/join/account.ts";
import { firstCharge, lastDay, mayRunOn, type Held } from "../../../../data/join/membership.ts";
import { giveBack, withdrawUntil } from "../../../../data/join/withdraw.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { useTrouble } from "../../post/parts/trouble-words.ts";
import { useMoney } from "../../../visitor/pay/parts/money.ts";
import { Mailed } from "./Mailed.tsx";
import { serviceName, useAct } from "./useAct.ts";

const Panel = ({ children }: { children: ReactNode }) => <section className="yellow col" style={{ gap: 8 }}>{children}</section>;

export function Status({ port, held, onWithdraw, onDone }: { port: MemberPort; held: Held; onWithdraw: () => void; onDone: () => void }) {
  const { t, rich, list } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const { act, busy, error } = useAct(port);
  const { mine, name, nextPrice } = held;
  const may = (what: (typeof mine.actions)[number]) => mine.actions.includes(what);
  const did = async (work: () => Promise<{ url: string | null }>) => {
    if (await act(work)) onDone();
  };
  const from = held.soldAt ?? mine.startedAt;
  const since = f.dayOf(from) === f.dayOf(new Date(port.now()).toISOString()) ? t("jn.sinceToday") : t("jn.since", { day: recent(from, port.now()) ? f.day(from) : f.month(from) });
  const until = withdrawUntil(mine);
  const back = giveBack(mine, held.periods, held.earlyStart, port.now());
  const renews = mine.renewsAt === null ? null : f.day(mine.renewsAt);
  const service = serviceName(mine.service);
  const ends = mine.endsAt === null ? null : f.day(lastDay(mine.endsAt, port.zone));
  const nextLine = renews === null ? null : <p className="jn-lead">{rich("jn.nextPayment", { price: f.money(nextPrice), day: renews })}</p>;
  /** Fourteen days, always said while they run. As the yellow panel where money was paid, and else in a line of its own. */
  const mind = until === null ? null : (
    <>
      <h2 style={{ fontSize: 24 }}>{t("jn.mindUntil", { day: f.day(until) })}</h2>
      <p className="jn-lead">{back.paid === 0 ? t("jn.nothingToGive") : rich("jn.wouldGet", { price: f.money(back.back) })}</p>
    </>
  );
  const withdraw = (kind: "line" | "plain") => <Btn kind={kind} onClick={onWithdraw}>{t("jn.withdraw")}</Btn>;
  const mindCard = mind === null ? null : <section className="card pad col" style={{ gap: 8 }}>{mind}<div className="row" style={{ marginTop: 8 }}>{withdraw("plain")}</div></section>;

  /** A new price waits for their yes, whatever else is going on: the mail about it sends them here. */
  const offered = mine.priceOffer == null || ends !== null ? null : (
    <section className="card pad col" style={{ gap: 8 }}>
      <h2 style={{ fontSize: 24 }}>{t("jn.keepPrice", { price: f.money(Number(mine.priceOffer.previous)) })}</h2>
      <p>{t("jn.newPrice", { level: name, price: money.per(Number(mine.priceOffer.amount), held.period, held.level?.every), day: f.day(mine.priceOffer.from) })}</p>
      {may("accept-price") ? <div className="row wrap"><Btn busy={busy} onClick={() => void did(() => port.memberships.acceptPrice(mine.id))}>{t("jn.agree", { price: f.money(Number(mine.priceOffer.amount)) })}</Btn></div> : null}
      <p className="mu">{t("jn.agreeNothing")}</p>
    </section>
  );
  const first = firstCharge(held);
  const fee = first === null || first === nextPrice ? null : t("jn.withFee", { price: f.money(first - nextPrice) });

  let panel: ReactNode;
  let after: ReactNode = mindCard;
  let sub: ReactNode = since;
  if (mine.status === "past_due" || mine.status === "lapsed") {
    const due = held.periods.filter((p) => p.state === "due").at(-1);
    const paid = may("pay") ? () => port.memberships.pay(mine.id) : may("manage") ? () => port.memberships.manage(mine.id) : null;
    panel = (
      <Note
        tone="warn" icon="triangle-alert" title={due === undefined ? t("jn.lateNoDay", { price: f.money(nextPrice) }) : t("jn.late", { price: f.money(due.due > 0 ? due.due : due.amount), day: f.day(due.from) })}
        action={paid === null ? undefined : <Btn kind="primary" busy={busy} onClick={() => void did(paid)}>{t("jn.payNow", { price: f.money(due === undefined || due.due === 0 ? nextPrice : due.due) })}</Btn>}
      >
        {mine.status === "lapsed" ? t("jn.lapsed", { level: name }) : mine.graceEndsAt === null ? t("jn.lateOpen", { level: name }) : t("jn.lateUntil", { level: name, day: f.day(mine.graceEndsAt) })}
      </Note>
    );
  } else if (ends !== null) {
    sub = "";
    panel = (
      <>
        <Panel>
          <h2 style={{ fontSize: 24 }}>{t("jn.cancelled", { level: name, day: ends })}</h2>
          <p>{may("undo-cancel") ? null : service === null ? t("jn.noUndo", { level: name }) : t("jn.noUndoAt", { service, level: name })} <Mailed port={port} held={held} kind="ending" since={held.endingAt} says="jn.mailedThis" /></p>
          {mayRunOn(held) ? <p>{t("jn.mayRunOn")}</p> : null}
          {mine.givesBack == null ? null : <p>{t("jn.cancelBack", { sum: f.money(Number(mine.givesBack.amount)) })}</p>}
          {may("undo-cancel") ? <div className="row" style={{ marginTop: 8 }}><Btn kind="line" icon="undo-2" busy={busy} onClick={() => void did(() => port.memberships.undoCancel(mine.id))}>{t("jn.undo")}</Btn></div> : null}
        </Panel>
        <Missing port={port} level={name} />
      </>
    );
  } else if (mine.pause != null) {
    const { from, until: to, state, fee } = mine.pause;
    const end = f.day(to);
    const shutIn = held.level === null ? name : list(held.level.opens.map((s) => s.name));
    panel = (
      <>
        <Panel>
          <h2 style={{ fontSize: 24 }}>{state === "running" ? t("jn.onBreak", { day: end }) : state === "declined" ? t("jn.breakDeclined") : t("jn.breakBooked", { from: f.day(from), until: end })}</h2>
          <p>{state === "declined" ? t("jn.breakDeclinedSub") : state === "unpaid" && fee !== null ? t("jn.breakUnpaid", { price: f.money(Number(fee)) }) : shutIn === "" ? t("jn.breakThenPlain", { price: f.money(nextPrice), day: end }) : rich("jn.breakThen", { spaces: shutIn, price: f.money(nextPrice), day: end })}</p>
        </Panel>
        <div className="row wrap">
          {may("pay-pause") ? <Btn kind="primary" busy={busy} onClick={() => void did(() => port.memberships.payPause(mine.id))}>{t("jn.payNow", { price: f.money(Number(fee ?? 0)) })}</Btn> : null}
          {may("resume") ? <Btn kind={state === "running" ? "primary" : "plain"} busy={busy} onClick={() => void did(() => port.memberships.resume(mine.id))}>{state === "running" ? t("jn.comeBack") : state === "declined" ? t("common.tryAgain") : t("jn.noBreakAfterAll")}</Btn> : null}
        </div>
      </>
    );
  } else if (mine.status === "scheduled") {
    panel = <Panel><h2 style={{ fontSize: 24 }}>{t("jn.startsOn", { level: name, day: f.day(mine.startsAt ?? mine.renewsAt ?? mine.startedAt) })}</h2><p>{t("jn.startsSub", { price: f.money(first ?? nextPrice) })}{fee === null ? "" : ` ${fee}`}</p></Panel>;
    sub = "";
  } else if (mine.status === "trialing") {
    const day = mine.trialEndsAt === null ? "" : f.day(mine.trialEndsAt);
    panel = (
      <>
        <Panel><h2 style={{ fontSize: 24 }}>{t("jn.freeTitle", { day })}</h2><p>{mine.way === "trial" ? t("jn.trialEndsItself") : t("jn.thenUntil", { price: money.per(nextPrice, held.next?.period ?? held.period, held.level?.every) })}</p>{mine.way === "trial" || renews === null ? null : <p className="jn-lead">{rich("common.sentence", { words: rich("jn.nextPayment", { price: f.money(first ?? nextPrice), day: renews }) })}{fee === null ? "" : ` ${fee}`}</p>}</Panel>
        {may("join") ? <Btn kind="primary" className="start" busy={busy} onClick={() => void did(() => port.memberships.join(mine.id))}>{t("jn.stayOn", { level: name })}</Btn> : null}
        {mine.way === "trial" ? null : <p className="mu">{t("jn.cancelBefore", { day })}</p>}
      </>
    );
  } else if (mind !== null && back.paid > 0) {
    panel = <><Panel>{mind}<div className="row" style={{ marginTop: 8 }}>{withdraw("line")}</div></Panel>{nextLine}</>;
    after = null;
  } else {
    const year = held.period === "year";
    panel = (
      <>
        <Panel>
          <p className="b">{year ? t("jn.runsOn", { day: mine.renewsAt === null ? "" : f.dayYear(mine.renewsAt) }) : t("jn.nextTitle")}</p>
          {renews === null ? null : <p className="jn-big num">{f.money(nextPrice)}</p>}
          <p className="jn-lead">{renews === null ? t("jn.noNext") : year ? t("jn.yearMail") : t("jn.onDayOnly", { day: renews })}</p>
        </Panel>
        {year ? <p>{t("jn.yearAfter")}</p> : null}
      </>
    );
  }
  return (
    <>
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h1" dir="auto">{name}</h1>
        {sub === "" ? null : <p className="jn-lead mu">{sub}</p>}
      </div>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      {panel}
      {offered}
      {held.next !== null && ends === null ? (
        <Note icon="refresh-cw" title={t("jn.changeBooked", { level: held.next.name, day: renews ?? "", price: money.per(held.next.price, held.next.period, held.next.every) })} action={<Btn busy={busy} onClick={() => void did(() => port.memberships.change(mine.id, mine.plan, "renewal"))}>{t("jn.stayOn", { level: name })}</Btn>} />
      ) : null}
      {after}
    </>
  );
}
/** Within the last month, the day; before that, the month. */
const recent = (at: string, now: number): boolean => now - Date.parse(at) < 31 * 86_400_000;

/** One question after a cancel, for whoever likes to answer it. It goes to the team as a message. */
function Missing({ port, level }: { port: MemberPort; level: string }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (text.trim() === "") return;
    setBusy(true);
    setError(null);
    try {
      await writeToTeam(port, t("jn.missingSubject", { level }), text);
      setSent(true);
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  if (sent) return <p className="jn-lead" role="status">{t("jn.missingThanks")}</p>;
  return (
    <div className="col">
      <TextBox label={t("jn.missing")} aside={t("jn.onlyIfYouLike")} rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn className="start" busy={busy} disabled={text.trim() === ""} onClick={() => void send()}>{t("post.send")}</Btn>
    </div>
  );
}
