/** A post read whole with its answers, a form for withdrawing that somebody sent, and the money of somebody who is not in. */
import { useState } from "react";

import { ANSWERS } from "../../../../app/features.ts";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Loading, Nothing, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Facts, Radio, TextBox } from "../../../../components/ui.tsx";
import type { Card } from "../../../../data/run/start.ts";
import { NotGivenBack } from "../../../../data/people/member.ts";
import { answer, lookedAt, readOut, readPost, settleOut, type Out, type OutWish, type Settle } from "../../../../data/run/today.ts";
import { endWithdrawn, readOwed } from "../../../../data/run/withdrew.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { Read, TeamPicture, useSave } from "../../settings/parts/shared.tsx";

export function AnswerForm({ port, post, card, name, ink = false, onSent }: { port: TeamPort; post: { id: string; spaceId: string }; card: Card; name: string; ink?: boolean; onSent?: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [words, setWords] = useState("");
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (words.trim() !== "") void save.run(() => answer(port, post, words, card.id), () => { setWords(""); setTried(false); tell(t("rn.answered")); onSent?.(); });
  };
  return (
    <div className="col">
      <TextBox label={t("rn.answerTo", { name })} rows={2} maxLength={5000} value={words} error={tried && words.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setWords(e.target.value)} />
      <Btn kind={ink ? "ink" : "primary"} className="start" busy={save.busy} onClick={press}>{t("rn.answer")}</Btn>
      {save.failed}
    </div>
  );
}
export function PostSheet({ port, id, card, onClose }: { port: TeamPort; id: string; card: Card | null; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Sheet title={t("rn.aPost")} onClose={onClose}>
      <Read read={() => readPost(port, id)} on={[id]}>
        {(post) =>
          post === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : (
            <>
              {post.title === "" ? null : <h3 dir="auto" style={{ fontSize: 26 }}>{post.title}</h3>}
              {post.body === "" ? null : <p dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{post.body}</p>}
              {post.pictures.map((p) => <span key={p.id} className="rn-whole"><TeamPicture port={port} id={p.id} /></span>)}
              <h3 className="b" style={{ fontSize: 19 }}>{post.answers.length === 0 ? t("rn.noAnswer") : t(post.answers.length === 1 ? "rn.oneAnswer" : "rn.someAnswers", { n: post.answers.length })}</h3>
              <ul>{post.answers.map((a) => <li key={a.id} className="rn-line"><p className="s"><b className="b">{a.by ?? t("rn.noName")}</b> <span className="mu">{a.team ? `${t("rn.ofTeam")} · ` : null}{f.when(a.at)}</span></p><p dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.body}</p></li>)}</ul>
              {!ANSWERS ? <Note>{t("rn.answersLater")}</Note> : card === null ? <Note>{t("rn.noCard")}</Note> : <AnswerForm port={port} post={post} card={card} name={t("rn.thisPost")} onSent={onClose} />}
            </>
          )
        }
      </Read>
    </Sheet>
  );
}
/** It counts from the moment it came in. What is to be done stands beside it, and that it was looked at is written down. */
export function WithdrawalSheet({ port, notice: w, onClose }: { port: TeamPort; notice: Settle["withdrawals"][number]; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  return (
    <Sheet title={t("rn.withdrew", { name: w.name })} onClose={onClose} foot={<><Btn kind="primary" large busy={save.busy} onClick={() => void save.run(() => lookedAt(port, w.id), () => { onClose(); tell(t("rn.saved")); })}>{t("rn.wasDone")}</Btn><Btn large onClick={onClose}>{t("rn.notNow")}</Btn></>}>
      <Facts rows={[[t("rn.cameIn"), f.when(w.at)], [t("rn.name"), <bdi key="n">{w.name}</bdi>], [t("rn.email"), <bdi key="e">{w.email}</bdi>], [t("rn.contract"), <bdi key="c">{w.contract}</bdi>], ...(w.which === null ? [] : [[t("rn.whatAbout"), <bdi key="w">{w.which}</bdi>] as const])]} />
      <p>{t("rn.withdrewDo")}</p>
      {save.failed}
    </Sheet>
  );
}

/**
 * Somebody withdrew, and the payment service was away. There is one way: it ends, and what they were told goes back, by the day
 * they declared it. Only the owner gets here.
 */
export function WithdrewSheet({ port, of, name, onClose }: { port: TeamPort; of: Settle["withdrew"][number]; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  /** It has ended, and so much could not be given back from here. */
  const [left, setLeft] = useState<number | null>(null);
  const held = useAsync(() => readOwed(port, of.membershipId), [of.membershipId]);
  const now = held.status === "ready" ? held.value : null;
  const press = () => {
    if (now !== null)
      void save.run(() => endWithdrawn(port, now), (done) => {
        if (done.left > 0) return setLeft(done.left);
        onClose();
        tell(t("rn.outDone"));
      });
  };
  const said = (sum: number) => (sum > 0 ? t("rn.endGiveBack", { sum: f.money(sum) }) : t("rn.endNothing"));
  return (
    <Sheet title={t("rn.outTitle", { name, level: of.level })} onClose={onClose} foot={left !== null || (held.status === "ready" && now === null) ? <Btn large onClick={onClose}>{t("common.close")}</Btn> : <><Btn kind="danger" large busy={save.busy} disabled={now === null} onClick={press}>{now === null ? t("rn.settleIt") : said(now.owed.sum)}</Btn><Btn large onClick={onClose}>{t("rn.notNow")}</Btn></>}>
      {held.status === "loading" ? <Loading /> : held.status === "error" ? <Offline onRetry={held.reload} /> : now === null ? <Note tone="warn">{t("rn.outNoMoney")}</Note> : left !== null ? <Note tone="warn" alert>{t("rn.stillOwed", { sum: f.money(left) })}</Note> : (
        <>
          <Facts rows={[[t("rn.declaredOn"), f.when(now.owed.withdrewAt)], ...now.owed.parts.map((p) => [p.period.kind === "fee" ? t("rn.partFee") : t("rn.partTime", { from: f.day(p.period.startsAt), to: f.day(new Date(Date.parse(p.period.endsAt) - 1).toISOString()) }), t("rn.partOf", { sum: f.money(p.amount), paid: f.money(p.period.amount) })] as const), [t("rn.goesBack"), f.money(now.owed.sum)]]} />
          <p>{t("rn.withdrewHolds", { name })}</p>
          {now.owed.byHand > 0 ? <Note tone="warn">{t("rn.byHand", { sum: f.money(now.owed.byHand) })}</Note> : null}
        </>
      )}
      {save.failed}
    </Sheet>
  );
}

/** What becomes of a level that opens nothing: ended, left to run out, or left as it is with a reason. Only the owner gets here. */
export function OutSheet({ port, out, name, onClose }: { port: TeamPort; out: Pick<Out, "membershipId" | "level" | "renews">; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  const [wish, setWish] = useState<OutWish | null>(null);
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const [stuck, setStuck] = useState(false);
  const held = useAsync(() => readOut(port, out.membershipId), [out.membershipId]);
  const money = held.status === "ready" ? held.value : null;
  const may = (action: string) => money?.actions.includes(action) === true;
  const sum = money?.unused ?? null;
  const ways: { wish: OutWish; label: string; sub: string }[] = [
    ...(may("cancel-now") && sum !== null && sum > 0 ? [{ wish: "refund" as const, label: t("rn.outRefund", { sum: f.money(sum) }), sub: t("rn.outRefundSub") }] : []),
    ...(may("cancel-now") ? [{ wish: "end" as const, label: t("rn.outEnd"), sub: t("rn.outEndSub") }] : []),
    ...(may("cancel") ? [{ wish: "stop" as const, label: t("rn.outStop"), sub: t("rn.outStopSub") }] : []),
    { wish: "leave" as const, label: t("rn.outLeave"), sub: t(out.renews ? "rn.outLeaveRuns" : "rn.outLeaveSub") },
  ];
  // Unasked, nothing is chosen that takes days from somebody without giving their money back.
  const chosen = wish ?? (ways.find((w) => w.wish !== "end") ?? ways[0]!).wish;
  const press = () => {
    setTried(true);
    if (chosen === "leave" && why.trim() === "") return;
    void save.run(async () => {
      try {
        await settleOut(port, out, money, chosen, why);
        return true;
      } catch (error) {
        if (!(error instanceof NotGivenBack)) throw error;
        return false;
      }
    }, (back) => {
      if (!back) return setStuck(true);
      onClose();
      tell(t("rn.outDone"));
    });
  };
  return (
    <Sheet title={t("rn.outTitle", { name, level: out.level })} onClose={onClose} foot={stuck ? <Btn large onClick={onClose}>{t("common.close")}</Btn> : <><Btn kind={chosen === "refund" || chosen === "end" ? "danger" : "primary"} large busy={save.busy} disabled={held.status !== "ready"} onClick={press}>{t("rn.settleIt")}</Btn><Btn large onClick={onClose}>{t("rn.notNow")}</Btn></>}>
      {held.status === "loading" ? <Loading /> : held.status === "error" ? <Offline onRetry={held.reload} /> : stuck ? <Note tone="warn" alert>{t("rn.outNotBack")}</Note> : (
        <>
          {money === null ? <Note tone="warn">{t("rn.outNoMoney")}</Note> : null}
          <fieldset className="rn-set">
            <legend className="vh">{t("rn.outTitle", { name, level: out.level })}</legend>
            {ways.map((w) => <Radio key={w.wish} name="out" checked={chosen === w.wish} onChange={() => setWish(w.wish)} label={w.label} sub={w.sub} />)}
          </fieldset>
          {chosen === "leave" ? <TextBox label={t("rn.outWhy")} rows={2} maxLength={500} value={why} hint={t("rn.outWhyHint")} error={tried && why.trim() === "" ? t("rn.outWhyError") : null} onChange={(e) => setWhy(e.target.value)} /> : null}
        </>
      )}
      {save.failed}
    </Sheet>
  );
}
