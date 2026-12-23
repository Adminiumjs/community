/**
 * What somebody says is wrong, and the decision about it: the words as they were with what was said around them, who said so,
 * what came before, the step, and the reason the person reads. The same page answers an objection, looks at what a helper hid,
 * and takes an order by the police.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, Go, Icon, Tag, TextBox, TextField } from "../../../components/ui.tsx";
import { DAYS } from "../../../data/order/ban.ts";
import { readCase, readThing, type Case, type Decided, type Ref, type ReportLine, type Said, type Someone, type Thing } from "../../../data/order/cases.ts";
import { Already, answerObjection, decide, mayPick, Moved, notYou, pick, REASON_MOST, stepsFor, takeBack, undoOf, usualFor, type NotYou, type Step, type Verdict } from "../../../data/order/decide.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Face } from "../../../staff/Face.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { Page } from "../../../staff/Frame.tsx";
import { changed, goTeam, tell, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { OneOf } from "../../visitor/report/parts.tsx";
import { TeamPicture } from "../settings/parts/shared.tsx";
import { BanFor } from "./BanSheet.tsx";
import { FindSheet, first, groundFrom, LawOrRule, MailSheet, nameOf, Part, Say, startOf, useReason, useRule, useStateWord, useTitleOf, useWho, type Draft } from "./parts.tsx";
import "../../visitor/report/order.css";

/** So long somebody may be on the way between closing a report and giving the decision its word. */
const ON_ITS_WAY = 60_000;

export default function Report({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const version = useTeam((s) => s.version);
  const [picked, setPicked] = useState<Ref | null>(null);
  useEffect(() => setPicked(null), [rest]);
  const read = useAsync(async () => {
    const one = rest === null ? null : await readCase(port, rest, picked);
    return { rest, one, other: one === null ? null : await notYou(port, one) };
  }, [port, rest, picked, version]);
  if (read.status === "error") return <Page title={t("team.reports")}><Offline onRetry={read.reload} /></Page>;
  // Another report's words don't stand under this one's address while it is read.
  if (read.status === "loading" || read.value.rest !== rest) return <Page title={t("team.reports")}><Loading /></Page>;
  const { one, other } = read.value;
  if (one === null) return <Page title={t("or.r.gone")} sub={<ToList />}><Nothing title={t("state.notFound")}>{t("or.r.goneSub")}</Nothing></Page>;
  return <Whole key={rest} port={port} one={one} other={other} onPicked={setPicked} />;
}
const ToList = () => {
  const { t } = useI18n();
  return <Back href={teamHref("reports")} onGo={() => goTeam("reports")}>{t("team.reports")}</Back>;
};

function Whole({ port, one, other, onPicked }: { port: TeamPort; one: Case; other: NotYou | null; onPicked: (ref: Ref) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const titleOf = useTitleOf();
  const who = useWho();
  const { thing, reports, objection } = one;
  const [report] = reports;
  const police = report?.source === "police";
  const name = nameOf(thing);
  const [again, setAgain] = useState(false);
  const [finding, setFinding] = useState(false);
  const [pickFailed, setPickFailed] = useState(false);
  const closed = report !== undefined && !report.open;
  // Closed, and no decision with it: on its way still, or it never got through.
  const lost = closed && one.made.length === 0;
  const waiting = lost && report.decidedAt !== null && port.now() - Date.parse(report.decidedAt) < ON_ITS_WAY;
  const title = objection !== null ? t("or.o.title", { name: who(objection.name) }) : police ? t("or.p.title") : titleOf(thing, name);
  const covered = reports.some((r) => r.reason === "intimate");
  const sub = objection !== null ? null : police ? t("or.p.asked", { when: f.when(report.at) }) : thing === null && report !== undefined ? t("or.r.number", { ref: report.ref, when: f.when(report.at) }) : null;
  const take = async (ref: Ref) => {
    setFinding(false);
    setPickFailed(false);
    // Kept on the report, for whoever looks at it next. Where that fails it still stands on the decision.
    try {
      const found = await readThing(port, ref);
      if (found !== null) await pick(port, report!.id, found);
    } catch {
      setPickFailed(true);
    }
    onPicked(ref);
  };
  return (
    <Page title={title} sub={<ToList />}>
      {sub === null ? null : <p className="mu">{sub}</p>}
      <div className="or-three">
        <div className="or-stack">
          {objection === null ? null : (
            <section className="yellow col" style={{ gap: 8 }}>
              <p className="s b">{t("or.o.wrote", { name: who(objection.name), when: f.when(objection.at) })}</p>
              <p className="or-quote" dir="auto">{t("common.quote", { words: objection.text })}</p>
            </section>
          )}
          {thing !== null ? <Thread port={port} thing={thing} covered={covered} reported={reports.length > 0} /> : report !== undefined ? (
            <section className="or-stack">
              <Part title={t("or.r.whatWrote")}>{report.note === null && report.quote === null ? <p className="mu">{t("or.r.noWords")}</p> : <p className="or-quote" dir="auto">{t("common.quote", { words: (report.note ?? report.quote)! })}</p>}</Part>
              {report.link === null ? null : <LinkLine link={report.link} />}
              {report.quote !== null ? <p className="mu">{t("or.r.wordsGone")}</p> : <p className="mu">{t("or.r.noMatch")}</p>}
              {mayPick(report) ? <Btn icon="search" className="start" onClick={() => setFinding(true)}>{t("or.r.pick")}</Btn> : null}
            </section>
          ) : <p className="mu">{t("or.r.wordsGone")}</p>}
          {pickFailed ? <Note tone="warn" icon="triangle-alert" alert>{t("or.r.pickFailed")}</Note> : null}
          {thing !== null && objection === null && mayPick(report) ? <Btn kind="quiet" className="start" onClick={() => setFinding(true)}>{t("or.r.pickOther")}</Btn> : null}
        </div>
        <div className="or-stack">
          <Facts port={port} one={one} police={police} closed={closed} />
        </div>
        <div className="or-stack">
          {other !== null ? <Look port={port} other={other} /> : objection !== null ? <Answer port={port} one={one} /> : waiting ? (
            <Nothing title={t("or.x.now")} action={<Btn icon="refresh-cw" onClick={changed}>{t("or.x.look")}</Btn>}>{t("or.x.nowSub")}</Nothing>
          ) : closed && !lost && !again ? <Made port={port} one={one} onAgain={() => setAgain(true)} /> : (
            <>
              {lost ? <Note tone="warn" icon="triangle-alert">{t("or.x.lost")}</Note> : null}
              <Decide port={port} one={one} police={police} onDone={() => setAgain(false)} />
            </>
          )}
        </div>
      </div>
      {finding ? <FindSheet port={port} title={t("or.r.pick")} onPick={(x) => void take(x)} onClose={() => setFinding(false)} /> : null}
    </Page>
  );
}

const LinkLine = ({ link }: { link: string }) => (/^https?:\/\/\S+$/i.test(link) ? <p><a href={link} target="_blank" rel="noopener noreferrer nofollow"><bdi>{link}</bdi></a></p> : <p dir="auto">{link}</p>);

// ── what was said ──
function Thread({ port, thing, covered, reported }: { port: TeamPort; thing: Thing; covered: boolean; reported: boolean }) {
  const { t } = useI18n();
  const STATE: Partial<Record<Thing["state"], MessageKey>> = { hidden: "or.r.isHidden", removed: "or.r.isRemoved", taken_back: "or.r.isBack", emptied: "or.r.isEmptied" };
  const state = STATE[thing.state];
  return (
    <section className="col" style={{ gap: 0 }}>
      <p className="mu" style={{ marginBottom: 10 }}>{thing.space === null ? t("or.r.asWas") : t("or.r.asWasIn", { space: thing.space })}</p>
      {state === undefined ? null : <p className="b row" style={{ gap: 8, marginBottom: 10 }}><Icon name="eye-off" size={18} />{t(state)}</p>}
      {thing.thread.map((s) => <Line key={`${s.target}${s.id}`} port={port} said={s} on={s.id === thing.id && s.target === thing.target} covered={covered} reported={reported} />)}
      {thing.more > 0 ? <p className="s mu" style={{ paddingTop: 10 }}>{t("or.r.more", { n: thing.more })}</p> : null}
    </section>
  );
}
function Line({ port, said, on, covered, reported }: { port: TeamPort; said: Said; on: boolean; covered: boolean; reported: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const [shown, setShown] = useState(!(on && covered));
  return (
    <article className="or-said" data-on={on}>
      <div className="row wrap" style={{ gap: "4px 10px" }}>
        <Face port={port} name={said.name} personId={said.personId} cardId={said.cardId} size={32} />
        {said.personId === null ? <b className="b"><bdi>{said.name ?? t(said.team ? "person.team" : "person.former")}</bdi></b> : <Go className="plain b" href={teamHref("member", said.personId)} onGo={() => goTeam("member", said.personId)}><bdi>{said.name ?? t("person.former")}</bdi></Go>}
        {said.team ? <Tag>{t("person.team")}</Tag> : null}
        <span className="s mu num">{f.when(said.at)}</span>
      </div>
      {said.title === null ? null : <p className="b" dir="auto" style={{ marginTop: 8 }}>{said.title}</p>}
      {said.body === "" ? null : <p className="p" dir="auto">{said.body}</p>}
      {said.body === "" && said.title === null && said.pictures.length === 0 ? <p className="mu">{t("or.r.noWordsLeft")}</p> : null}
      {said.pictures.length === 0 ? null : shown ? said.pictures.map((p) => <figure key={p.id} className="pics"><TeamPicture port={port} id={p.id} />{p.words === null ? null : <figcaption className="s mu">{p.words}</figcaption>}</figure>) : (
        <button type="button" className="or-cover" onClick={() => setShown(true)}><Icon name="eye-off" size={28} /><span>{t("or.r.cover")}</span></button>
      )}
      {on && reported ? <p className="s b" style={{ marginTop: 8 }}>{t("or.r.this")}</p> : null}
    </article>
  );
}

// ── the facts ──
function Facts({ port, one, police, closed }: { port: TeamPort; one: Case; police: boolean; closed: boolean }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const reasonOf = useReason();
  const word = useStateWord();
  const rule = useRule();
  const who = useWho();
  const [all, setAll] = useState(false);
  const { reports, thing, objection, hide } = one;
  const due = reports.filter((r) => r.open && r.due !== null).map((r) => r.due!).sort()[0];
  const intimate = reports.some((r) => r.reason === "intimate");
  const shown = all ? reports : reports.slice(0, 3);
  const [against] = objection === null ? [] : one.made;
  return (
    <>
      {closed || due === undefined ? null : (
        <section className="yellow col" style={{ gap: 4 }}>
          <p className="s b">{t(police ? "or.r.answerBy" : "or.r.decideBy")}</p>
          <p className="or-say">{f.when(due)}</p>
          {Date.parse(due) < port.now() ? <p className="b">{t("or.r.late")}</p> : police ? <p>{t("or.p.hour")}</p> : intimate ? <p>{t("or.r.byLaw")}</p> : null}
        </section>
      )}
      {objection === null ? null : (
        <Part title={t("or.o.what")}>
          {against !== undefined ? (
            <>
              <p><b className="b">{word(against)}</b>{against.until === null ? "" : `${comma}${t("or.o.until", { day: f.day(against.until) })}`}</p>
              {rule(against) === null ? null : <p>{rule(against)}</p>}
              {against.reason === null ? null : <p dir="auto">{t("common.quote", { words: against.reason })}</p>}
              <p className="s mu">{against.by === null ? f.when(against.at) : t("or.o.by", { by: against.by, when: f.when(against.at) })}</p>
            </>
          ) : hide !== null ? <HideFacts one={one} /> : null}
        </Part>
      )}
      {objection === null && hide !== null ? <Part title={t("or.r.whoHid")}><HideFacts one={one} /></Part> : null}
      {reports.length === 0 ? null : (
        <Part title={t("or.r.whyWho")}>
          {police ? <p>{t("or.p.typed", { when: f.when(reports[0]!.at) })}</p> : (
            <>
              {reports.length > 1 ? <p className="or-big b">{t("rn.people", { n: reports.length })}</p> : null}
              <ul className="col" style={{ gap: 14 }}>{shown.map((r) => <Reporter key={r.id} port={port} r={r} reason={reasonOf(r.reason)} when={f.when(r.at)} words={thing !== null} />)}</ul>
              {reports.length > shown.length ? <Btn kind="quiet" className="start" onClick={() => setAll(true)}>{t("or.r.andMore", { n: reports.length - shown.length })}</Btn> : null}
              <p className="s mu">{t("or.r.onlyTeam")}</p>
            </>
          )}
        </Part>
      )}
      <Part title={t("or.r.before")}>
        {one.person === null ? <p className="mu">{t(thing === null ? "or.r.oncePicked" : thing.by.kind === "team" ? "or.r.byTeam" : "or.r.withAccount")}</p> : one.before.length === 0 && one.hidden === 0 ? <p>{t("or.r.nothingBefore")}</p> : (
          <ul className="col" style={{ gap: 8 }}>
            {one.before.map((d) => <li key={d.id}><b className="b">{word(d)}</b>{comma}{f.when(d.at)}{rule(d) === null ? null : <span className="s mu" style={{ display: "block" }}>{rule(d)}</span>}</li>)}
            {one.hidden === 0 ? null : <li>{t("or.r.hidTimes", { n: one.hidden })}</li>}
          </ul>
        )}
        {one.person === null || one.person.gone ? null : <Go href={teamHref("member", one.person.id)} onGo={() => goTeam("member", one.person!.id)}>{t("or.r.open", { name: who(one.person.name) })}</Go>}
      </Part>
    </>
  );
}
function HideFacts({ one }: { one: Case }) {
  const { t } = useI18n();
  const f = useFormat();
  const hide = one.hide!;
  return (
    <>
      <p>{hide.by === null ? t("or.r.hidden") : t(hide.helper ? "or.r.hidHelper" : "or.r.hidTeam", { name: hide.by })}</p>
      <p dir="auto">{t("common.quote", { words: hide.reason })}</p>
      <p className="s mu">{f.when(hide.at)}</p>
    </>
  );
}
function Reporter({ port, r, reason, when, words }: { port: TeamPort; r: ReportLine; reason: string; when: string; words: boolean }) {
  const { t, comma } = useI18n();
  return (
    <li className="row start" style={{ gap: 10, alignItems: "flex-start" }}>
      <Face port={port} name={r.by.name} personId={r.by.id} size={32} />
      <div className="grow" style={{ lineHeight: 1.35 }}>
        <p className="b"><bdi>{r.by.name ?? t(r.source === "outside" ? "or.r.noAccount" : "person.former")}</bdi></p>
        {r.by.email === null ? null : <p className="s"><bdi>{r.by.email}</bdi></p>}
        <p className="s mu">{reason}{comma}{when}</p>
        {words && r.note !== null ? <p dir="auto" style={{ marginTop: 4 }}>{t("common.quote", { words: r.note })}</p> : null}
        {words && r.link !== null ? <LinkLine link={r.link} /> : null}
      </div>
    </li>
  );
}

// ── deciding ──
function Decide({ port, one, police, onDone }: { port: TeamPort; one: Case; police: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const who = useWho();
  const community = String(useTeam((s) => s.settings)?.["name"] ?? "");
  const { thing } = one;
  const inTeam = one.author !== null;
  const steps = stepsFor(thing, inTeam);
  const reason = one.reports[0]?.reason ?? null;
  const usual = police ? null : usualFor(steps, reason, thing);
  const [draft, setDraft] = useState<Draft>(() => (police ? { ...startOf("illegal"), own: "" } : startOf(reason)));
  const [step, setStep] = useState<Step | null>(null);
  const [remove, setRemove] = useState<"leave" | "remove" | null>(null);
  const [state, setState] = useState<"idle" | "busy">("idle");
  const [error, setError] = useState<ReactNode>(null);
  const [mail, setMail] = useState(false);
  const [sheet, setSheet] = useState<"pause" | "ban" | null>(null);
  const on = useRef(false);
  // The words moved on while this page was open: a step that is no longer there is not chosen any more.
  const chosen = step !== null && steps.includes(step) ? step : null;
  const person: Someone | null = thing?.by.kind === "member" ? thing.by.person : null;
  const name = who(nameOf(thing));
  const toSheet = chosen === "paused" || chosen === "banned";
  // Nobody reads why nothing follows; the team does.
  const quiet = chosen === "no_action" || person === null;
  const ruled: Draft = police ? { ...draft, law: true, own: draft.own.trim() === "" ? "" : t("or.p.rule", { number: draft.own.trim() }) } : draft;
  const clears = chosen === "no_action" || chosen === "put_back";
  const ground = groundFrom(ruled, one.rules, clears);
  const asksWords = chosen === "warned" && thing !== null && thing.target !== "card" && (thing.state === "shown" || thing.state === "hidden");
  const ready = chosen !== null && ground !== null && (!asksWords || remove !== null);
  const label: Record<Step, MessageKey> = { no_action: "or.s.no_action", hidden_now: "or.s.hidden_now", kept_hidden: "or.s.kept_hidden", put_back: "or.s.put_back", removed: "or.s.removed", warned: "or.s.warned", paused: "or.s.paused", banned: "or.s.banned", card_emptied: "or.s.card_emptied" };
  const does: Record<Step, MessageKey> = { no_action: "or.w.no_action", hidden_now: "or.w.hidden_now", kept_hidden: "or.w.kept_hidden", put_back: "or.w.put_back", removed: "or.w.removed", warned: "or.w.warned", paused: "or.w.paused", banned: "or.w.banned", card_emptied: "or.w.card_emptied" };
  // Put back and "stays hidden" say it to somebody who knows already that it was hidden.
  const mails = !quiet && chosen !== "kept_hidden" && !toSheet;

  const send = async () => {
    if (!ready || on.current || ground === null || toSheet) return;
    on.current = true;
    setState("busy");
    setError(null);
    const verdict: Verdict = { ...ground, step: chosen as Verdict["step"], alsoRemove: asksWords && remove === "remove" };
    try {
      await decide(port, one, verdict);
      setMail(false);
      tell(t(chosen === "no_action" ? "or.x.closed" : "or.x.decided"));
      onDone();
      changed();
    } catch (cause) {
      setMail(false);
      setError(cause instanceof Already ? (cause.by === null ? t("or.x.already") : t("or.x.alreadyBy", { by: cause.by })) : cause instanceof Moved ? t("or.x.moved") : t("state.notSent"));
      changed();
    }
    on.current = false;
    setState("idle");
  };
  return (
    <section className="or-stack" aria-label={t("or.g.now")}>
      {police ? (
        <TextField label={t("or.p.number")} hint={t("or.p.numberHint")} value={draft.own} maxLength={60} dir="auto" onChange={(e) => setDraft({ ...draft, own: e.target.value })} />
      ) : <LawOrRule value={draft} rules={one.rules} onChange={setDraft} />}
      {thing === null ? <p className="mu">{t("or.r.pickFirst")}</p> : null}
      <OneOf name="step" legend={t("or.g.now")} value={chosen} onPick={setStep} options={steps.map((s) => ({ value: s, label: <>{t(label[s])}{s === usual ? <> <Tag>{t("or.s.usual")}</Tag></> : null}</>, sub: t(does[s], { name, days: f.count(DAYS.at(-1)!, "day") }) }))} />
      {asksWords ? <OneOf name="words" legend={t(thing.target === "post" ? "or.b.andPost" : "or.b.andAnswer")} value={remove} onPick={setRemove} options={[{ value: "remove", label: t("or.s.removed") }, { value: "leave", label: t(thing.state === "hidden" ? "or.s.kept_hidden" : "or.b.leave") }]} /> : null}
      <Say label={police ? t("or.p.did") : quiet ? t("or.g.whyOwn") : t("or.g.why", { name })} value={draft.reason} onChange={(v) => setDraft({ ...draft, reason: v })} />
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="row wrap">
        {toSheet ? <Btn kind="primary" large disabled={ground === null} onClick={() => setSheet(chosen === "banned" ? "ban" : "pause")}>{t(chosen === "banned" ? "or.g.toBan" : "or.g.toPause")}</Btn> : (
          <>
            {mails ? <Btn icon="mail" disabled={!ready} onClick={() => setMail(true)}>{t("or.g.preview")}</Btn> : null}
            <Btn kind="primary" style={{ minWidth: 110 }} busy={state === "busy"} disabled={!ready} onClick={() => void send()}>{t(police ? "or.p.done" : "or.g.decide")}</Btn>
          </>
        )}
      </div>
      {ready || (toSheet && ground !== null) ? null : <p className="s mu">{t(clears ? "or.g.sayWhy" : "or.g.missing")}</p>}
      {police ? <p className="s mu">{t("or.p.real")}</p> : null}
      {mail && person !== null && ground !== null && chosen !== null ? <MailSheet who={person} community={community} kind={chosen === "hidden_now" ? "hidden" : "decided"} state={chosen} ground={ground} busy={state === "busy"} onSend={() => void send()} onClose={() => setMail(false)} {...(asksWords && remove === "remove" ? { more: <p className="mu">{t("or.m.second")}</p> } : {})} /> : null}
      {sheet !== null && person?.admission != null ? <BanFor port={port} person={{ id: person.id, name: person.name ?? "", admissionId: person.admission.id }} one={one} reportId={one.reports[0]?.id ?? null} draft={ruled} start={sheet} onClose={(id) => { setSheet(null); if (id !== null) onDone(); }} /> : null}
    </section>
  );
}

function Made({ port, one, onAgain }: { port: TeamPort; one: Case; onAgain: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const word = useStateWord();
  const rule = useRule();
  const who = useWho();
  const [last] = one.made as [Decided];
  const mine = one.made.some((d) => d.byUser !== null && d.byUser === port.me().id);
  const told = one.made.some((d) => d.personId !== null && !["no_action", "put_back", "lifted"].includes(d.state));
  return (
    <>
      <section className="yellow col" style={{ gap: 8 }}>
        <p className="or-say">{last.by === null ? t("or.r.decidedAt", { when: f.when(last.at) }) : t("or.r.decidedBy", { by: first(last.by), when: f.when(last.at) })}</p>
        {one.made.map((d) => (
          <div key={d.id} className="col" style={{ gap: 2 }}>
            <p className="b">{word(d)}</p>
            {rule(d) === null ? null : <p>{rule(d)}</p>}
          </div>
        ))}
        {last.reason === null ? null : <p dir="auto">{t("common.quote", { words: last.reason })}</p>}
      </section>
      {told ? <p className="mu">{t(mine ? "or.r.canObjectMine" : "or.r.canObject", { name: who(one.person?.name ?? null) })}</p> : null}
      {one.thing === null ? null : <Btn className="start" onClick={onAgain}>{t("or.r.again")}</Btn>}
    </>
  );
}
function Look({ port, other }: { port: TeamPort; other: NotYou }) {
  const { t } = useI18n();
  return (
    <section className="or-stack">
      <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
        <Face port={port} name={other.other} cardId={other.cardId} size={40} />
        <div><p className="b">{t(other.why === "decided" ? "or.o.youDid" : "or.o.isYours")}</p><p>{t("or.o.other", { name: first(other.other) })}</p></div>
      </div>
    </section>
  );
}

// ── answering an objection ──
function Answer({ port, one }: { port: TeamPort; one: Case }) {
  const { t } = useI18n();
  const f = useFormat();
  const who = useWho();
  const objection = one.objection!;
  const name = who(objection.name);
  const undo = undoOf(one);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"right" | "stays" | null>(null);
  const [error, setError] = useState<ReactNode>(null);
  const on = useRef(false);
  const run = async (as: "right" | "stays", work: () => Promise<void>) => {
    if (on.current) return;
    on.current = true;
    setBusy(as);
    setError(null);
    try {
      await work();
      tell(t("or.o.sent", { name }));
    } catch (cause) {
      setError(cause instanceof Already ? (cause.by === null ? t("or.x.already") : t("or.x.alreadyBy", { by: cause.by })) : cause instanceof Moved ? t("or.x.moved") : t("state.notSent"));
    }
    on.current = false;
    setBusy(null);
    changed();
  };
  const follows = { words: "or.o.backWords", pause: "or.o.backPause", ban: "or.o.backBan", removed: "or.o.backRemoved", nothing: "or.o.backNothing" } as const;
  if (objection.state !== "open") {
    // Said to be right, and what follows from it is still missing.
    const open = objection.state === "upheld" && undo.what !== "nothing" && undo.what !== "removed";
    return (
      <>
        <section className="yellow col" style={{ gap: 8 }}>
          <p className="or-say">{t(objection.state === "upheld" ? "or.o.upheld" : "or.o.kept")}</p>
          {objection.answer === null ? null : <p dir="auto">{t("common.quote", { words: objection.answer })}</p>}
          <p className="s">{objection.by === null ? f.when(objection.answeredAt ?? objection.at) : t("or.o.by", { by: objection.by, when: f.when(objection.answeredAt ?? objection.at) })}</p>
        </section>
        {open ? <Note tone="warn" icon="triangle-alert" title={t("or.o.notYet")} action={<Btn kind="primary" busy={busy !== null} onClick={() => void run("right", () => takeBack(port, one, objection.answer ?? t("or.o.upheld")))}>{t("or.o.takeNow")}</Btn>}>{t(follows[undo.what], { name })}</Note> : null}
        {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      </>
    );
  }
  const answered = text.trim() !== "";
  return (
    <>
      <TextBox className="or-box" label={t("or.o.answer", { name })} rows={5} maxLength={REASON_MOST} placeholder={t("or.o.answerHint")} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="col" style={{ gap: 10 }}>
        <Btn kind="primary" large wide busy={busy === "right"} disabled={!answered || busy !== null} onClick={() => void run("right", () => answerObjection(port, one, true, text))}>{t(undo.what === "removed" || undo.what === "nothing" ? "or.o.rightOnly" : "or.o.right", { name })}</Btn>
        <Btn large wide busy={busy === "stays"} disabled={!answered || busy !== null} onClick={() => void run("stays", () => answerObjection(port, one, false, text))}>{t("or.o.stays")}</Btn>
      </div>
      <p className="s mu">{t(follows[undo.what], { name })}</p>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
    </>
  );
}
