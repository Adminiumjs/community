/** What the team does with one member's membership and place here. Each says first what it means for the person. */
import { useState, type ReactNode } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Btn, Check, Radio, SelectField, TextBox, TextField } from "../../../components/ui.tsx";
import { endNow, lift, NotGivenBack, openByHand, readByHand, settleBan, type MoneyOpen, type OneMember } from "../../../data/people/member.ts";
import { refusedBy } from "../../../data/people/ask.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { MoneyPanel, TeamPort } from "../../../staff/port.ts";
import { changed, tell } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";

/** What a membership may do now, as far as this page offers it; Adminium says which of them for whom. */
export type Act = "change" | "pause" | "resume" | "cancel" | "undo-cancel" | "end" | "paid";
/** Until when a level stays open while a payment is late comes with a later part of the port. */
export type Money = MoneyPanel & { graceEndsAt?: string | null };

type Fail = "line" | "refused" | "back" | null;
function useDo() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail>(null);
  const go = async (work: () => Promise<unknown>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setFail(null);
    try {
      await work();
      done();
    } catch (error) {
      setFail(error instanceof NotGivenBack ? "back" : refusedBy(error) ? "refused" : "line");
    }
    setBusy(false);
    changed();
  };
  return { busy, go, said: fail === null ? null : <Note tone="danger" icon="circle-alert" alert>{t(fail === "line" ? "state.notSent" : fail === "back" ? "pe.notGivenBack" : "pe.refusedNow")}</Note> };
}
const Foot = ({ label, danger = false, busy, disabled, onDo, onClose }: { label: ReactNode; danger?: boolean; busy: boolean; disabled?: boolean; onDo: () => void; onClose: () => void }) => {
  const { t } = useI18n();
  return <><Btn kind={danger ? "danger" : "primary"} large busy={busy} disabled={disabled === true} onClick={onDo}>{label}</Btn><Btn large onClick={onClose}>{t("pe.leaveIt")}</Btn></>;
};
/** How money can come by hand, in Adminium's names. */
const WAY: Record<string, MessageKey> = { card: "pe.w.card", cash: "pe.w.cash", "bank-transfer": "pe.w.transfer", transfer: "pe.w.transfer", "till-receipt": "pe.w.till" };
interface Props { port: TeamPort; one: OneMember; name: string; money: Money; onClose: () => void }

export function MoneySheet({ act, ...props }: Props & { act: Act }) {
  if (act === "end") return <EndNow {...props} />;
  if (act === "change") return <Change {...props} />;
  return <Plain act={act} {...props} />;
}
function Plain({ act, port, one, name, money, onClose }: Props & { act: Exclude<Act, "end" | "change"> }) {
  const { t } = useI18n();
  const f = useFormat();
  const { busy, go, said } = useDo();
  const level = one.membership?.level ?? "";
  const through = one.membership?.trialEndsAt ?? one.membership?.paidThrough ?? null;
  const day = through === null ? null : f.day(through);
  const { due } = money;
  const [reference, setReference] = useState("");
  const [way, setWay] = useState(money.ways.find((w) => w.endsWith("transfer")) ?? money.ways[0] ?? "");
  const [key] = useState(() => crypto.randomUUID().replaceAll("-", "").slice(0, 24));
  const input = act === "paid" ? { action: "desk-payment", periodId: due?.periodId, way, reference: reference.trim() === "" ? null : reference.trim(), key } : { action: act };
  const begun = one.membership?.status === "paused";
  const texts: Record<typeof act, [title: string, words: string, label: string, done: string]> = {
    cancel: [t("pe.stopTitle", { level }), day === null ? t("pe.stopSubNow", { name, level }) : t("pe.stopSub", { name, level, day }), t("pe.stopDo"), t("pe.stopDone")],
    "undo-cancel": [t("pe.undoTitle", { level }), t("pe.undoSub", { name, level }), t("pe.undoDo"), t("pe.undoDone")],
    pause: [t("pe.pauseTitle"), day === null ? t("pe.pauseSubNow", { level }) : t("pe.pauseSub", { level, day }), t("pe.pauseDo"), t("pe.pauseDone")],
    resume: [t("pe.resumeTitle"), t(begun ? "pe.resumeSub" : "pe.resumeSubBooked", { name, level }), t("pe.resumeDo"), t("pe.resumeDone")],
    paid: [t("pe.paidTitle", { sum: f.money(due?.amount ?? 0) }), t("pe.paidSub", { name, level }), t("pe.paidDo"), t("pe.paidDone")],
  };
  const [title, words, label, done] = texts[act];
  return (
    <Sheet title={title} onClose={onClose} foot={<Foot label={label} danger={act === "cancel"} busy={busy} onClose={onClose} onDo={() => void go(() => port.act(money.id, input), () => { tell(done); onClose(); })} />}>
      <p style={{ fontSize: 18 }}>{words}</p>
      {act === "paid" && money.ways.length > 1 ? <SelectField label={t("pe.paidWay")} value={way} onPick={setWay} options={money.ways.map((w) => ({ value: w, label: t(WAY[w] ?? "pe.w.transfer") }))} /> : null}
      {act === "paid" ? <TextField label={t("pe.paidRef")} aside={t("pe.ifYouLike")} value={reference} maxLength={64} onChange={(e) => setReference(e.target.value)} /> : null}
      {act === "undo-cancel" || act === "pause" || act === "resume" ? <p className="mu">{t("pe.onlyIfAsked", { name })}</p> : null}
      {said}
    </Sheet>
  );
}
function Change({ port, one, name, money, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { busy, go, said } = useDo();
  const { plans } = money;
  const [plan, setPlan] = useState(plans[0]?.id ?? "");
  const to = plans.find((p) => p.id === plan);
  const when = one.membership?.renewsAt ?? one.membership?.paidThrough ?? null;
  return (
    <Sheet title={t("pe.changeTitle", { name })} onClose={onClose} foot={<Foot label={t("pe.changeDo")} busy={busy} disabled={to === undefined} onClose={onClose} onDo={() => void go(() => port.act(money.id, { action: "change", plan }), () => { tell(t("pe.changeDone")); onClose(); })} />}>
      <SelectField label={t("pe.changeTo")} value={plan} onPick={setPlan} options={plans.map((p) => ({ value: p.id, label: `${p.name}, ${f.money(p.amount)}` }))} />
      <p style={{ fontSize: 18 }}>{when === null ? t("pe.changeSubNext", { level: one.membership?.level ?? "" }) : t("pe.changeSub", { level: one.membership?.level ?? "", day: f.day(when) })}</p>
      <p className="mu">{t("pe.onlyIfAsked", { name })}</p>
      {said}
    </Sheet>
  );
}

/** A sum as somebody types it, with a comma or a point; null when it is none. */
export const sumOf = (typed: string): number | null => (/^\d{1,7}([.,]\d{1,2})?$/.test(typed.trim()) ? Number(typed.trim().replace(",", ".")) : null);
type Back = "unused" | "other" | "none";
/** How much goes back: the unused days as Adminium works them out, another sum up to what was paid, or nothing. */
function Refund({ name, unused, paid, back, onBack, sum, onSum, wrong }: { name: string; unused: number | null; paid: number; back: Back; onBack: (b: Back) => void; sum: string; onSum: (s: string) => void; wrong: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <fieldset className="col" style={{ gap: 6 }}>
      <legend className="b" style={{ padding: 0, marginBottom: 6 }}>{t("pe.whatBack")}</legend>
      {unused === null || unused <= 0 ? null : <Radio name="back" checked={back === "unused"} onChange={() => onBack("unused")} label={t("pe.backUnused", { sum: f.money(unused) })} />}
      {paid > 0 && unused !== null ? <Radio name="back" checked={back === "other"} onChange={() => onBack("other")} label={t("pe.backOther")} /> : null}
      {back === "other" ? <TextField label={t("pe.backSum")} inputMode="decimal" value={sum} onChange={(e) => onSum(e.target.value)} hint={t("pe.backMost", { sum: f.money(paid) })} {...(wrong ? { error: t("pe.backWrong", { sum: f.money(paid) }) } : {})} /> : null}
      <Radio name="back" checked={back === "none"} onChange={() => onBack("none")} label={t("pe.backNone", { name })} />
    </fieldset>
  );
}
const paidNow = (one: OneMember, today: string): number => one.payments.find((p) => p.membershipId === one.membership?.id && p.kind === "period" && p.state === "paid" && p.from <= today && p.until >= today)?.amount ?? 0;
function useRefund(port: TeamPort, one: OneMember, money: MoneyPanel | null, start?: Back) {
  const f = useFormat();
  const paid = paidNow(one, f.dayOf(new Date(port.now()).toISOString()));
  const unused = money?.unused ?? null;
  const [back, setBack] = useState<Back>(start ?? (unused !== null && unused > 0 ? "unused" : "none"));
  const [sum, setSum] = useState("");
  const typed = sumOf(sum);
  const wrong = back === "other" && sum !== "" && (typed === null || typed <= 0 || typed > paid);
  const refund = back === "none" ? null : back === "unused" ? unused : typed;
  return { refund, ready: back !== "other" || (typed !== null && !wrong), field: { unused, paid, back, onBack: setBack, sum, onSum: setSum, wrong } };
}
export function EndNow({ port, one, name, money, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { busy, go, said } = useDo();
  const r = useRefund(port, one, money);
  const level = one.membership?.level ?? "";
  return (
    <Sheet title={t("pe.endTitle", { level })} onClose={onClose} foot={<Foot danger label={r.refund === null ? t("pe.endDoNone") : t("pe.endDo", { sum: f.money(r.refund) })} busy={busy} disabled={!r.ready} onClose={onClose} onDo={() => void go(() => endNow(port, money.id, r.refund), () => { tell(t("pe.endDone")); onClose(); })} />}>
      <p style={{ fontSize: 18 }}>{t("pe.endSub", { name, level })}</p>
      <Refund name={name} {...r.field} />
      {said}
    </Sheet>
  );
}

/** After a ban: what becomes of what they paid. The person is told, whichever it is. */
export function SettleSheet({ port, one, name, money, open, start, onClose }: Omit<Props, "money"> & { money: MoneyPanel | null; open: MoneyOpen; start: Back; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const { busy, go, said } = useDo();
  const runs = money !== null && money.actions.includes("cancel-now");
  const r = useRefund(port, one, money, runs ? start : "none");
  const [end, setEnd] = useState(open.wish !== "keep");
  const [why, setWhy] = useState("");
  const [gone, setGone] = useState("");
  // It has ended already, by this page or in Adminium: what is left is to write down what became of the money.
  const sum = runs ? r.refund : gone.trim() === "" ? null : sumOf(gone);
  const ready = runs ? (end ? r.ready : true) : gone.trim() === "" || sum !== null;
  const none = (runs && !end) || sum === null;
  return (
    <Sheet title={t("pe.settleTitle", { name })} onClose={onClose} foot={<Foot danger={runs} label={none ? t(runs && end ? "pe.endDoNone" : "pe.settleDo") : runs ? t("pe.endDo", { sum: f.money(sum) }) : t("pe.settleDo")} busy={busy} disabled={!ready || (none && why.trim() === "")} onClose={onClose} onDo={() => void go(() => settleBan(port, open, money, { end, refund: none ? null : sum, why }), () => { tell(t("pe.settleDone", { name })); onClose(); })} />}>
      {runs ? (
        <>
          <fieldset className="col" style={{ gap: 6 }}>
            <legend className="b" style={{ padding: 0, marginBottom: 6 }}>{t("pe.settleHow", { level: one.membership?.level ?? "" })}</legend>
            <Radio name="end" checked={end} onChange={() => setEnd(true)} label={t("pe.settleEnd")} />
            <Radio name="end" checked={!end} onChange={() => setEnd(false)} label={t("pe.settleOut")} />
          </fieldset>
          {end ? <Refund name={name} {...r.field} /> : null}
        </>
      ) : <TextField label={t("pe.settleGone")} aside={t("pe.settleGoneAside")} inputMode="decimal" value={gone} onChange={(e) => setGone(e.target.value)} hint={t("pe.settleGoneSub")} {...(ready ? {} : { error: t("pe.sumWrong") })} />}
      {none ? <TextBox label={t("pe.settleWhy", { name })} value={why} maxLength={500} rows={2} onChange={(e) => setWhy(e.target.value)} hint={t("pe.settleWhySub")} /> : null}
      {said}
    </Sheet>
  );
}

export function LiftSheet({ port, one, name, onClose }: { port: TeamPort; one: OneMember; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const { busy, go, said } = useDo();
  const [reason, setReason] = useState("");
  const banned = one.admission?.state === "banned";
  return (
    <Sheet title={t(banned ? "pe.liftTitle" : "pe.liftPauseTitle", { name })} onClose={onClose} foot={<Foot label={t(banned ? "pe.liftDo" : "pe.liftPauseDo")} busy={busy} disabled={reason.trim() === ""} onClose={onClose} onDo={() => void go(() => lift(port, { id: one.id, admissionId: one.admission!.id }, reason), () => { tell(t("pe.liftDone", { name })); onClose(); })} />}>
      <p style={{ fontSize: 18 }}>{t(banned ? "pe.liftSub" : "pe.liftPauseSub", { name })}</p>
      <TextBox label={t("pe.reason")} value={reason} maxLength={1000} rows={3} onChange={(e) => setReason(e.target.value)} hint={t("pe.reasonSub", { name })} />
      {said}
    </Sheet>
  );
}

/** Opens spaces for one person by hand, all of a level's or single ones. */
export function ByHandSheet({ port, one, name, onClose }: { port: TeamPort; one: OneMember; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const { busy, go, said } = useDo();
  const held = useAsync(() => readByHand(port), []);
  const has = new Set(one.spaces.map((s) => s.id));
  const [chosen, setChosen] = useState<string[]>([]);
  const set = (ids: string[], on: boolean) => setChosen((now) => (on ? [...new Set([...now, ...ids])] : now.filter((id) => !ids.includes(id))));
  return (
    <Sheet title={t("pe.handTitle", { name })} onClose={onClose} foot={<Foot label={t("pe.handDo")} busy={busy} disabled={chosen.length === 0} onClose={onClose} onDo={() => void go(() => openByHand(port, one.id, chosen), () => { tell(t("pe.handDone", { name })); onClose(); })} />}>
      <p>{t("pe.handSub", { name })}</p>
      {held.status === "error" ? <Offline onRetry={held.reload} /> : held.status === "loading" ? <Loading /> : held.value.spaces.every((s) => has.has(s.id)) ? <p className="b">{t("pe.handNone", { name })}</p> : (
        <>
          {held.value.levels.map((l) => {
            const left = l.spaces.filter((s) => !has.has(s));
            return left.length === 0 ? null : <Check key={l.id} checked={left.every((s) => chosen.includes(s))} onChange={(on) => set(left, on)} label={t("pe.handLevel", { level: l.name })} sub={left.map((id) => held.value.spaces.find((s) => s.id === id)?.name ?? "").join(", ")} />;
          })}
          <fieldset className="col" style={{ gap: 0 }}>
            <legend className="b" style={{ padding: 0, marginBottom: 6 }}>{t("pe.handSingle")}</legend>
            {held.value.spaces.filter((s) => !has.has(s.id)).map((s) => <Check key={s.id} checked={chosen.includes(s.id)} onChange={(on) => set([s.id], on)} label={s.name} />)}
          </fieldset>
        </>
      )}
      {said}
    </Sheet>
  );
}
