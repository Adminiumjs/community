/**
 * Pausing or banning a member. Everything it does stands on it before it is pressed, the money too: what was paid, how much of
 * it is left, and what goes back. The access shuts with the decision; what became of the money is said after it.
 */
import { useRef, useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import { Face } from "../../../staff/Face.tsx";
import type { BanSheetProps } from "../../../staff/pieces.tsx";
import { Sheet } from "../../../components/Sheet.tsx";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Chips, Go, Icon, Radio, TextBox } from "../../../components/ui.tsx";
import { ban, DAYS, maySettle, pause, readStanding, settle, writeSettled, type Along, type Money, type Open, type Standing, type Wish } from "../../../data/order/ban.ts";
import { readCase, type Case } from "../../../data/order/cases.ts";
import { Already, Moved, reportOf, type Ground } from "../../../data/order/decide.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, goTeam, tell } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { OneOf } from "../../visitor/report/parts.tsx";
import { groundFrom, LawOrRule, Say, startOf, useWho, type Draft } from "./parts.tsx";
import "../../visitor/report/order.css";

const DAY = 86_400_000;

export default function BanSheet({ port, person, reportId, start, onClose }: BanSheetProps) {
  return <BanFor port={port} person={person} one={null} reportId={reportId} draft={null} start={start} onClose={onClose} />;
}
/** The same, from the page of a report: with what it is about, and what was typed there already. */
export function BanFor({ port, person, one: given, reportId, draft, start, onClose }: BanSheetProps & { one: Case | null; draft: Draft | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const name = useWho()(person.name);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const read = useAsync(async () => {
    const [standing, one] = await Promise.all([readStanding(port, person.id, today), given === null && reportId !== null ? readCase(port, reportId) : given]);
    return { standing, one };
  }, [port, person.id, reportId]);
  const [which, setWhich] = useState(start);
  // Closing after something was done tells the page behind it to read again.
  const [done, setDone] = useState<string | null>(null);
  const close = () => { onClose(done); if (done !== null) changed(); };
  const title = t(done !== null ? "or.b.isOut" : which === "ban" ? "or.b.ban" : "or.b.pause", { name });
  if (read.status !== "ready") return <Sheet title={title} onClose={close}>{read.status === "error" ? <Offline onRetry={read.reload} /> : <Loading />}</Sheet>;
  const { standing, one } = read.value;
  if (standing === null || standing.inTeam !== null || standing.banned !== null || standing.person.admission === null || !["active", "paused"].includes(standing.person.admission.state))
    if (done === null) return <Sheet title={title} onClose={close}><Cannot standing={standing} name={name} id={person.id} onClose={close} /></Sheet>;
  return (
    <Sheet title={title} onClose={close}>
      <Form {...{ port, one, reportId, which, setWhich, start: draft, name }} standing={standing!} onDone={setDone} onClose={(id) => { onClose(id); changed(); }} />
    </Sheet>
  );
}
function Cannot({ standing, name, id, onClose }: { standing: Standing | null; name: string; id: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  if (standing?.inTeam != null) return <Nothing title={t(standing.inTeam === "me" ? "or.b.isYou" : "or.b.isTeam", { name })}>{t("or.b.isTeamSub")}</Nothing>;
  if (standing?.banned != null) return <Nothing title={t("or.b.already", { name })} action={<Go className="btn" href={teamHref("member", id)} onGo={() => { onClose(); goTeam("member", id); }}>{t("or.r.open", { name })}</Go>}>{standing.banned.at === "" ? undefined : standing.banned.by === null ? f.when(standing.banned.at) : t("or.b.alreadyBy", { by: standing.banned.by, when: f.when(standing.banned.at) })}</Nothing>;
  return <Nothing title={t("or.b.notIn", { name })}>{t("or.b.notInSub")}</Nothing>;
}

interface FormProps { port: TeamPort; standing: Standing; one: Case | null; reportId: string | null; which: "pause" | "ban"; setWhich: (which: "pause" | "ban") => void; start: Draft | null; name: string; onDone: (id: string) => void; onClose: (id: string | null) => void }
function Form({ port, standing, one, reportId, which, setWhich, start, name, onDone, onClose }: FormProps) {
  const { t } = useI18n();
  const f = useFormat();
  const { person, money, rules } = standing;
  const [draft, setDraft] = useState<Draft>(start ?? startOf(one?.reports[0]?.reason ?? null));
  const [words, setWords] = useState<"leave" | "remove" | null>(null);
  const [days, setDays] = useState<number>(7);
  const settles = maySettle(money);
  const back = money?.panel?.unused ?? null;
  const [wish, setWish] = useState<Wish>("end_refund");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const on = useRef(false);
  const [error, setError] = useState<ReactNode>(null);
  const [out, setOut] = useState<{ id: string; open: Open | null; ground: Ground } | null>(null);

  const thing = one?.thing ?? null;
  // Words that are still to be read are a question of their own: a ban leaves what somebody wrote.
  const asksWords = thing !== null && thing.target !== "card" && (thing.state === "shown" || thing.state === "hidden");
  const ground = groundFrom(draft, rules);
  // Nothing was paid for the days that are left: there is nothing to give back, and that is the whole reason.
  const nothingPaid = money !== null && settles && (back === null || back <= 0);
  const wanted: Wish = nothingPaid && wish === "end_refund" ? "end_no_refund" : wish;
  const reason = nothingPaid && wanted === "end_no_refund" ? t(money.disputed ? "or.b.disputedWhy" : "or.b.nothingPaid") : wanted === "keep" && why.trim() === "" ? t("or.b.keepWhy") : why;
  const ready = ground !== null && (!asksWords || words !== null) && (which === "pause" || !settles || wanted !== "end_no_refund" || reason.trim() !== "");
  const until = f.dayOf(new Date(port.now() + days * DAY).toISOString());
  const paused = person.admission!.state === "paused" ? person.admission!.pausedUntil?.slice(0, 10) ?? null : null;
  const along: Along = { one, reportId: reportId ?? (one === null ? null : reportOf(one)), removeWords: words === "remove" };
  const who = { id: person.id, admissionId: person.admission!.id };

  const go = async (work: () => Promise<void>) => {
    if (on.current) return;
    on.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Already ? t(cause.by === null ? "or.x.already" : "or.x.alreadyBy", { by: cause.by ?? "" }) : cause instanceof Moved ? t("or.x.moved") : t("state.notSent"));
    }
    on.current = false;
    setBusy(false);
  };
  const press = () => go(async () => {
    if (ground === null) return;
    if (which === "pause") {
      const id = await pause(port, who, along, ground, days);
      tell(t("or.b.pausedToast", { name, day: f.day(until) }));
      return onClose(id);
    }
    const { decisionId, open } = await ban(port, who, along, ground, money, settles ? wanted : null, reason);
    setOut({ id: decisionId, open, ground });
    onDone(decisionId);
  });

  if (out !== null) return <After {...{ out, money, settles, wish: wanted, name, busy, error, onClose }} again={() => go(async () => setOut({ ...out, open: await settle(port, out.id, money!, settles ? wanted : null, reason) }))} byHand={() => go(async () => { await writeSettled(port, out.id, back, ""); setOut({ ...out, open: null }); })} />;
  return (
    <>
      <div className="or-ban">
        <div className="or-stack">
          <div className="row" style={{ gap: 18 }}>
            <Face port={port} name={person.name} personId={person.id} size={64} />
            <div>
              <p className="or-say"><bdi>{person.name ?? name}</bdi></p>
              <p className="mu">{money === null ? t("or.b.free") : money.level}</p>
            </div>
          </div>
          <Chips label={t("team.ban")} value={which} onPick={setWhich} options={[{ value: "pause", label: t("or.s.paused") }, { value: "ban", label: t("or.s.banned") }]} />
          <LawOrRule value={draft} rules={rules} onChange={setDraft} />
          {asksWords ? <OneOf name="words" legend={t(thing.target === "post" ? "or.b.andPost" : "or.b.andAnswer")} value={words} onPick={setWords} options={[{ value: "remove", label: t("or.s.removed") }, { value: "leave", label: t(thing.state === "hidden" ? "or.s.kept_hidden" : "or.b.leave") }]} /> : null}
          <Say label={t("or.g.why", { name })} value={draft.reason} onChange={(reason) => setDraft({ ...draft, reason })} />
        </div>
        <div className="or-stack">
          {which === "pause" ? (
            <>
              <h3 className="or-say">{t("or.b.howLong")}</h3>
              <Chips label={t("or.b.howLong")} value={String(days)} onPick={(v) => setDays(Number(v))} options={DAYS.map((n) => ({ value: String(n), label: f.count(n, "day") }))} />
              <section className="yellow col" style={{ gap: 6 }}>
                <p className="or-say">{t("or.b.until", { name, day: f.day(until) })}</p>
                <p>{t("or.b.byItself")}</p>
              </section>
              {paused === null ? null : <Note tone={paused > until ? "warn" : undefined} icon="circle-pause">{t(paused > until ? "or.b.shorter" : "or.b.instead", { name, day: f.day(paused) })}</Note>}
              <p>{t(money === null ? "or.b.eventsFree" : "or.b.events", { name })}</p>
            </>
          ) : (
            <>
              <h3 className="or-say">{t("or.b.atOnce")}</h3>
              <ul className="or-checks">
                {[t("or.b.out", { name }), ...(money === null || !money.panel?.actions.includes("cancel") ? [] : [t("or.b.renewal")]), t(money === null ? "or.b.stillFree" : "or.b.still", { name })].map((line) => <li key={line} className="row"><Icon name="check" /><span>{line}</span></li>)}
              </ul>
              {money === null ? <p className="mu">{t("or.b.noMoney")}</p> : settles ? <MoneyPart {...{ money, back, nothingPaid, wish: wanted, setWish, why, setWhy, name }} /> : money.panel === null ? <Note tone="warn" icon="triangle-alert" title={t("or.b.noPanel")}>{t("or.b.noPanelSub")}</Note> : (
                <section className="yellow col" style={{ gap: 6 }}><p className="or-say">{t("or.b.renewal")}</p><p>{t("or.b.rest")}</p></section>
              )}
            </>
          )}
          {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
          <Btn kind={which === "pause" ? "primary" : "danger"} className={which === "pause" ? "start" : "start or-red"} large busy={busy} disabled={!ready} onClick={() => void press()}>
            {which === "pause" ? t("or.b.doPause", { days: f.count(days, "day") }) : settles && wanted === "end_refund" ? t("or.b.doBanBack", { sum: f.money(back ?? 0) }) : settles && wanted === "end_no_refund" && !nothingPaid ? t("or.b.doBanNone") : t("or.s.banned")}
          </Btn>
          {ready ? null : <p className="s mu">{t("or.b.missing")}</p>}
        </div>
      </div>
    </>
  );
}
function MoneyPart({ money, back, nothingPaid, wish, setWish, why, setWhy, name }: { money: Money; back: number | null; nothingPaid: boolean; wish: Wish; setWish: (wish: Wish) => void; why: string; setWhy: (why: string) => void; name: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const refund = <Radio name="money" checked={wish === "end_refund"} onChange={() => setWish("end_refund")} label={<b className="b">{t("or.b.endBack", { sum: f.money(back ?? 0) })}</b>} />;
  return (
    <section className="col" style={{ gap: 12 }}>
      <h3 className="or-say">{t("or.b.money")}</h3>
      {money.disputed ? <Note tone="warn" icon="circle-alert" title={t("or.b.disputed")}>{t("or.b.disputedSub")}</Note> : null}
      {money.paid === null ? null : <p className="mu">{t("or.b.paid", { sum: f.money(money.paid.amount), day: f.day(money.paid.at) })} {t("or.b.unused", { n: money.paid.left, of: money.paid.days })}{nothingPaid ? "" : ` ${t("or.b.counted", { name })}`}</p>}
      <div className="col" style={{ gap: 4 }} role="radiogroup" aria-label={t("or.b.money")}>
        {nothingPaid ? null : wish === "end_refund" ? <div className="yellow" style={{ padding: "8px 16px" }}>{refund}</div> : refund}
        <Radio name="money" checked={wish === "end_no_refund"} onChange={() => setWish("end_no_refund")} label={t(nothingPaid ? "or.b.endNow" : "or.b.endNone")} sub={nothingPaid ? t(money.disputed ? "or.b.disputedNone" : "or.b.nothingPaid") : t("or.b.endNoneSub")} />
        {wish === "end_no_refund" && !nothingPaid ? <div style={{ paddingInlineStart: 36 }}><TextBox className="or-box" label={t("or.b.whyNone")} rows={2} maxLength={500} value={why} hint={t("or.b.reads", { name })} onChange={(e) => setWhy(e.target.value)} /></div> : null}
        <Radio name="money" checked={wish === "keep"} onChange={() => setWish("keep")} label={money.until === null ? t("or.b.runOut") : t("or.b.runOutOn", { day: f.day(money.until) })} sub={t("or.b.runOutSub", { name })} />
        {wish === "keep" ? <div style={{ paddingInlineStart: 36 }}><TextBox className="or-box" label={t("or.b.whyKeep")} aside={t("or.in.optional")} rows={2} maxLength={500} value={why} hint={t("or.b.reads", { name })} onChange={(e) => setWhy(e.target.value)} /></div> : null}
      </div>
    </section>
  );
}
function After({ out, money, settles, wish, name, busy, error, again, byHand, onClose }: { out: { id: string; open: Open | null }; money: Money | null; settles: boolean; wish: Wish; name: string; busy: boolean; error: ReactNode; again: () => void; byHand: () => void; onClose: (id: string) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const sum = f.money(money?.panel?.unused ?? 0);
  const { open } = out;
  return (
    <>
      {open !== null ? (
        <Note tone="warn" icon="triangle-alert" alert title={open === "renewal" ? t("or.a.renewal") : open === "note" ? t("or.a.note") : open === "back" ? t("or.a.back", { sum }) : t("or.a.money")}>{t(open === "renewal" ? "or.a.renewalSub" : open === "note" ? "or.a.noteSub" : open === "back" ? "or.a.backSub" : "or.a.moneySub")}</Note>
      ) : money === null ? null : (
        <section className="yellow col" style={{ gap: 6 }} role="status">
          <p className="or-say">{!settles ? t("or.b.renewal") : wish === "end_refund" ? t("or.a.went", { sum }) : t(wish === "keep" ? "or.a.runs" : "or.a.ended", { level: money.level, day: money.until === null ? "" : f.day(money.until) })}</p>
          <p>{!settles ? t("or.b.rest") : wish === "end_refund" ? t("or.a.wentSub", { level: money.level }) : t("or.a.nothingBack")}</p>
        </section>
      )}
      <div className="col" style={{ gap: 6 }}>
        <h3 className="h3">{t("or.a.told", { name })}</h3>
        <p>{t(money === null ? "or.a.toldFree" : "or.a.toldSub")}</p>
      </div>
      {open !== null ? <p className="mu">{t("or.a.stays")}</p> : null}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="row wrap">
        {open === null || open === "back" ? null : <Btn kind="primary" large busy={busy} onClick={again}>{t("common.tryAgain")}</Btn>}
        {open === "back" && settles ? <Btn kind="primary" large busy={busy} onClick={byHand}>{t("or.a.byHand")}</Btn> : null}
        <Btn kind={open === null ? "primary" : "plain"} large disabled={busy} onClick={() => onClose(out.id)}>{t("or.in.done")}</Btn>
      </div>
    </>
  );
}
