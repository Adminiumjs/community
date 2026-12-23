/**
 * One person: how it stands with them, what they wrote, what was decided, and what the team may do. Which steps a membership
 * can take is Adminium's to say, for this person of the team; the page only names them.
 */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import { BanSheet } from "../../../staff/pieces.tsx";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Loading, Nothing, Note, Offline } from "../../../components/States.tsx";
import { Back, Btn, Go, Table, Tag, TextBox } from "../../../components/ui.tsx";
import { NOTE_MOST, readMember, saveNote, takeOffList, type OneMember, type Payment } from "../../../data/people/member.ts";
import { firstName } from "../../../data/run/who.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { NATIVE, type Language } from "../../../i18n/locale.ts";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, goTeam, tell, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useSave } from "../settings/parts/shared.tsx";
import { NewMessage } from "../threads/NewMessage.tsx";
import { FacePic, useMoment, useNamed } from "./shared.tsx";
import { ByHandSheet, LiftSheet, MoneySheet, SettleSheet, type Act, type Money } from "./sheets.tsx";

export default function Member({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const version = useTeam((s) => s.version);
  const held = useAsync(() => (rest === null ? Promise.resolve(null) : readMember(port, rest)), [version, rest]);
  const back = <Back href={teamHref("members")} onGo={() => goTeam("members")}>{t("team.members")}</Back>;
  if (held.status !== "ready") return <Page title={t("team.members")}>{held.status === "error" ? <Offline onRetry={held.reload} /> : <Loading />}</Page>;
  if (held.value === null) return <Page title={t("team.members")}>{back}<Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing></Page>;
  return <main id="main" className="wide t-main" tabIndex={-1}>{back}{held.value.forgotten ? <Former port={port} one={held.value} /> : <One key={held.value.id} port={port} one={held.value} />}</main>;
}

const Block = ({ title, children }: { title: ReactNode; children: ReactNode }) => <section className="pe-block"><h2>{title}</h2>{children}</section>;

/** What Adminium offers for a membership, in the order the page shows it. */
const ACTS: { act: Act; needs: string; label: MessageKey }[] = [
  { act: "paid", needs: "desk-payment", label: "pe.a.paid" },
  { act: "change", needs: "change", label: "pe.a.change" },
  { act: "pause", needs: "pause", label: "pe.a.pause" },
  { act: "resume", needs: "resume", label: "pe.a.resume" },
  { act: "cancel", needs: "cancel", label: "pe.a.cancel" },
  { act: "undo-cancel", needs: "undo-cancel", label: "pe.a.undo" },
  { act: "end", needs: "cancel-now", label: "pe.a.end" },
];
type Open = Act | "write" | "ban" | "lift" | "hand" | "settle" | "settle-other" | "settle-none" | null;

function One({ port, one }: { port: TeamPort; one: OneMember }) {
  const { t, comma } = useI18n();
  const when = useMoment(port);
  const full = useNamed()(one.name);
  const name = one.name === null ? full : firstName(full);
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const { admission, membership } = one;
  const money = one.money === "unknown" ? null : one.money;
  const state = admission?.state ?? "";
  const inside = state === "active" || state === "paused";
  const me = port.me();
  const acts = money === null || state === "banned" ? [] : ACTS.filter((a) => money.actions.includes(a.needs) && (a.act !== "change" || money.plans.length > 0) && (a.act !== "paid" || money.due !== null));
  const settle = one.moneyOpen !== null && me.can("payments", "read");
  const facts = [
    one.place, one.email === null ? null : <bdi key="mail">{one.email}</bdi>, one.language === null ? null : (NATIVE[one.language as Language] ?? one.language),
    admission?.letInAt == null ? (admission === null ? null : t("pe.askedOn", { when: when(admission.askedAt) })) : t("pe.camePast", { when: when(admission.letInAt) }), one.seen === null ? (inside ? t("pe.neverHere") : null) : t("pe.lastHere", { when: when(one.seen) }),
    one.invitation === null ? null : t("pe.byInvitation", { name: one.invitation }),
  ].filter((x) => x !== null);
  return (
    <>
      <div className="pe-head">
        <FacePic port={port} name={one.name} picture={one.picture} size={112} />
        <div style={{ minWidth: 0 }}>
          <h1 className="h1">{full}</h1>
          <p className="mu" style={{ fontSize: 18, marginTop: 4 }}>{facts.map((x, i) => <span key={i}>{i === 0 ? null : " · "}<bdi>{x}</bdi></span>)}</p>
        </div>
      </div>
      {one.namesake === null ? null : <Note tone="warn" icon="triangle-alert" title={t("pe.namesake", { name: one.namesake })}>{t("pe.namesakeSub")}</Note>}
      <div className="pe-one">
        <div>
          {one.decided.length === 0 ? null : <DecidedBlock one={one} when={when} />}
          <MembershipBlock one={one} />
          <Block title={`${t("pe.nPosts", { n: one.posts })}${comma}${t("post.answers", { n: one.answers })}`}>
            {one.wrote.length === 0 ? <p className="mu">{t("pe.wroteNothing")}</p> : <ul>{one.wrote.map((w) => <li key={`${w.kind}${w.id}`}><p className="clamp" dir="auto">{t("pe.quote", { text: w.text })}</p><p className="s mu"><bdi>{w.space}</bdi> · {when(w.at)}</p></li>)}</ul>}
          </Block>
          {one.decided.length === 0 ? <DecidedBlock one={one} when={when} /> : null}
          <SpacesBlock port={port} one={one} name={name} onHand={inside && me.can("space_people", "create") ? () => setOpen("hand") : null} />
          {one.threads.length === 0 ? null : (
            <Block title={t("team.messages")}>
              <ul>{one.threads.slice(0, 5).map((m) => <li key={m.id} className="row"><span className="grow"><Go href={teamHref("message", m.id)} onGo={() => goTeam("message", m.id)}><bdi>{m.subject}</bdi></Go> <span className="s mu">{when(m.at)}</span></span><span className={m.state === "open" ? "new" : "s mu"}>{t(`pe.t.${m.state}`)}</span></li>)}</ul>
            </Block>
          )}
        </div>
        <aside>
          <Standing one={one} name={name} money={money} settle={settle} onOpen={setOpen} />
          <div className="pe-acts">
            {state === "applied" ? <Go className="btn btn-p" href={teamHref("approve")} onGo={() => goTeam("approve")}>{t("pe.answerRequest")}</Go> : null}
            {me.can("threads", "create") && one.email !== null ? <Btn kind={state === "applied" ? "plain" : "primary"} icon="mail" onClick={() => setOpen("write")}>{t("pe.writeTo", { name })}</Btn> : null}
            {acts.map((a) => <Btn key={a.act} onClick={() => setOpen(a.act)}>{t(a.label)}</Btn>)}
            {(state === "banned" || state === "paused") && me.can("decisions", "create") ? <Btn onClick={() => setOpen("lift")}>{t(state === "banned" ? "pe.a.lift" : "pe.a.liftPause")}</Btn> : null}
            {settle && money !== null && money.actions.includes("cancel-now") ? <><Btn onClick={() => setOpen("settle-other")}>{t("pe.a.otherSum")}</Btn><Btn onClick={() => setOpen("settle-none")}>{t("pe.a.endNone")}</Btn></> : null}
            {inside && me.can("decisions", "create") ? one.ofTeam ? <p className="s mu">{t("pe.onTeam", { name })}</p> : <Btn icon="ban" onClick={() => setOpen("ban")}>{t("team.ban")}</Btn> : null}
          </div>
          {one.money === "unknown" ? <Note tone="warn" icon="credit-card" action={<Btn onClick={changed}>{t("common.tryAgain")}</Btn>}>{t("pe.moneyUnknown")}</Note> : null}
          {one.asked.length === 0 ? null : <Block title={t("pe.whenJoining")}>{one.asked.map((a, i) => <div key={i}><p className="s mu"><bdi>{a.question}</bdi></p><p dir="auto">{t("pe.quote", { text: a.answer })}</p></div>)}</Block>}
          {admission === null ? null : <NoteBlock port={port} admissionId={admission.id} note={one.note} name={name} />}
        </aside>
      </div>
      {open === "write" ? <NewMessage port={port} to={[one]} onClose={(id) => { close(); if (id !== null) goTeam("message", id); }} /> : null}
      {open === "ban" && admission !== null ? <BanSheet port={port} person={{ id: one.id, name: full, admissionId: admission.id }} reportId={null} start="pause" onClose={(id) => { close(); if (id !== null) changed(); }} /> : null}
      {open === "lift" ? <LiftSheet port={port} one={one} name={name} onClose={close} /> : null}
      {open === "hand" ? <ByHandSheet port={port} one={one} name={name} onClose={close} /> : null}
      {(open === "settle" || open === "settle-other" || open === "settle-none") && one.moneyOpen !== null ? <SettleSheet port={port} one={one} name={name} money={money} open={one.moneyOpen} start={open === "settle" ? ((money?.unused ?? 0) > 0 ? "unused" : "none") : open === "settle-other" ? "other" : "none"} onClose={close} /> : null}
      {open !== null && money !== null && membership !== null && ACTS.some((a) => a.act === open) ? <MoneySheet act={open as Act} port={port} one={one} name={name} money={money} onClose={close} /> : null}
    </>
  );
}

/** The one thing that is the matter, if something is. */
function Standing({ one, name, money, settle, onOpen }: { one: OneMember; name: string; money: Money | null; settle: boolean; onOpen: (o: Open) => void }) {
  const { t, colon } = useI18n();
  const f = useFormat();
  const { admission, membership: m } = one;
  const panel = (title: string, words?: ReactNode, action?: ReactNode) => <section className="yellow col" style={{ gap: 8 }}><h2 style={{ fontSize: 25 }}>{title}</h2>{words === undefined ? null : <p>{words}</p>}{action}</section>;
  if (one.moneyOpen !== null) {
    const unused = money?.unused ?? null;
    const runs = money !== null && money.actions.includes("cancel-now");
    const button = !settle ? <p className="b">{t("pe.ownerSettles")}</p> : runs && unused !== null && unused > 0 ? <Btn kind="ink" className="start" onClick={() => onOpen("settle")}>{t("pe.endDo", { sum: f.money(unused) })}</Btn> : <Btn kind="ink" className="start" onClick={() => onOpen("settle")}>{t("pe.settleOpen")}</Btn>;
    return panel(unused !== null && unused > 0 ? t("pe.notSettledSum", { sum: f.money(unused) }) : t("pe.notSettled"), t(m !== null && ["ended", "lapsed"].includes(m.status) ? "pe.notSettledEnded" : m?.status === "ending" ? "pe.notSettledStopped" : "pe.notSettledRuns", { level: m?.level ?? "" }), button);
  }
  if (m?.status === "past_due") {
    const due = one.payments.find((p) => p.state === "due");
    const sum = due === undefined ? null : due.due > 0 ? due.due : due.amount;
    return panel(sum === null ? t("pe.notThrough") : t("pe.notThroughSum", { sum: f.money(sum) }), <>{due === undefined ? null : `${f.day(due.from)}${colon}`}{money?.graceEndsAt == null ? t("pe.tryAgainOpen", { level: m.level }) : t("pe.tryAgainUntil", { level: m.level, day: f.day(money.graceEndsAt) })}</>);
  }
  if (admission?.state === "paused") return panel(admission.pausedUntil === null ? t("pe.isPaused", { name }) : t("pe.isPausedUntil", { name, day: f.day(admission.pausedUntil) }), t("pe.isPausedSub"));
  if (admission?.state === "banned") return panel(admission.bannedAt === null ? t("pe.isBanned", { name }) : t("pe.isBannedSince", { name, day: f.day(admission.bannedAt) }), t("pe.isBannedSub"));
  if (admission?.state === "applied") return panel(t("pe.waitsForYou", { name }));
  if (admission?.state === "refused") return panel(t("pe.wasRefused", { name }), t("pe.wasRefusedSub"));
  if (admission?.state === "left") return panel(admission.leftAt === null ? t("pe.hasLeft", { name }) : t("pe.hasLeftOn", { name, day: f.day(admission.leftAt) }));
  if (admission === null) return panel(t("pe.neverAsked", { name }), t("pe.neverAskedSub"));
  return null;
}

const STATE: Record<string, MessageKey> = { due: "pe.p.due", paid: "pe.p.paid", refunded: "pe.p.refunded", disputed: "pe.p.disputed", void: "pe.p.void" };
function Payments({ list, late }: { list: Payment[]; late: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Table
      label={t("pe.payments")} rows={list} keyOf={(p) => p.id}
      columns={[
        { head: t("pe.p.day"), cell: (p) => <span className="num">{f.day(p.from)}</span> },
        { head: t("pe.p.what"), cell: (p) => (p.kind === "trial" ? t("pe.p.trial", { level: p.level, day: f.day(p.until) }) : p.kind === "fee" ? t("pe.p.fee", { level: p.level }) : p.kind === "difference" ? t("pe.p.difference", { level: p.level }) : t("pe.p.period", { level: p.level, day: f.day(p.until) })) },
        { head: t("pe.p.state"), cell: (p) => (p.kind === "trial" ? t("pe.p.started") : p.state === "due" && late ? <b className="b" style={{ color: "var(--warn)" }}>{t("pe.p.failed")}</b> : t(STATE[p.state] ?? "pe.p.due")) },
        { head: t("pe.p.sum"), cell: (p) => f.money(p.amount), end: true },
      ]}
    />
  );
}
const EVERY: Record<string, MessageKey> = { day: "pe.by.day", week: "pe.by.week", month: "pe.by.month", quarter: "pe.by.quarter", year: "pe.by.year" };
function MembershipBlock({ one }: { one: OneMember }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const m = one.membership;
  if (m === null) return one.admission !== null && ["active", "paused", "banned"].includes(one.admission.state) ? <Block title={t("pe.free")}><p>{t("pe.freeSub")}</p></Block> : null;
  const line =
    m.status === "ended" ? (m.endsAt === null ? t("pe.m.ended") : t("pe.m.endedOn", { day: f.day(m.endsAt) }))
    : m.status === "ending" ? t("pe.m.ending", { day: f.day(m.endsAt ?? m.paidThrough ?? "") })
    : m.status === "paused" ? t("pe.m.paused")
    : m.status === "lapsed" ? t("pe.m.lapsed")
    : m.status === "scheduled" ? t("pe.m.scheduled")
    : m.status === "trial" && m.trialEndsAt !== null ? t("pe.m.trial", { day: f.day(m.trialEndsAt) })
    : m.pausesAt !== null ? t("pe.m.pausesAt", { day: f.day(m.pausesAt) })
    : m.nextLevel !== null && m.renewsAt !== null ? t("pe.m.next", { level: m.nextLevel, day: f.day(m.renewsAt) })
    : m.renewsAt !== null && m.status === "active" ? t("pe.m.renews", { day: f.day(m.renewsAt) }) : null;
  const by = EVERY[m.period];
  return (
    <Block title={m.every === 1 && by !== undefined ? `${m.level}${comma}${t(by)}` : m.level}>
      {line === null ? null : <p className="mu">{line}</p>}
      {one.payments.length === 0 ? <p className="mu">{t("pe.neverPaid")}</p> : <Payments list={one.payments} late={m.status === "past_due"} />}
    </Block>
  );
}

const DECIDED: Record<string, MessageKey> = { no_action: "pe.d.no_action", kept_hidden: "pe.d.kept_hidden", put_back: "pe.d.put_back", removed: "pe.d.removed", warned: "pe.d.warned", paused: "pe.d.paused", banned: "pe.d.banned", lifted: "pe.d.lifted", card_emptied: "pe.d.card_emptied" };
function DecidedBlock({ one, when }: { one: OneMember; when: (at: string) => string }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Block title={t("pe.decided")}>
      {one.decided.length === 0 ? <p className="mu">{t("pe.decidedNothing")}</p> : (
        <ul>{one.decided.map((d) => <li key={d.id} className="pe-decided"><span className="mu num">{when(d.at)}</span><span><b className="b">{t("common.sentence", { words: `${t(DECIDED[d.state] ?? "pe.d.no_action")}${d.until === null ? "" : ` ${t("pe.s.until", { day: f.day(d.until) })}`}` })}</b> {d.rule === null ? null : <><bdi>{d.rule}</bdi> </>}{d.reason === null ? null : <bdi>{d.reason}</bdi>}{d.by === null ? null : <span className="mu"> {t("pe.byWhom", { name: d.by })}</span>}</span></li>)}</ul>
      )}
    </Block>
  );
}

function SpacesBlock({ port, one, name, onHand }: { port: TeamPort; one: OneMember; name: string; onHand: (() => void) | null }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  if (one.admission === null || !["active", "paused"].includes(one.admission.state)) return null;
  return (
    <Block title={t("team.spaces")}>
      {one.spaces.length === 0 ? <p className="mu">{t("pe.noSpaces")}</p> : (
        <ul>
          {one.spaces.map((s) => (
            <li key={s.id} className="row wrap">
              <span className="grow"><Go href={teamHref("space", s.id)} onGo={() => goTeam("space", s.id)}>{s.name}</Go> {s.helper ? <Tag>{t("pe.helper")}</Tag> : null} {s.open ? null : <span className="s mu">{t("pe.notOpen")}</span>}{s.listed === null || s.helper ? null : <span className="s mu"> {t("pe.byHand")}</span>}</span>
              {s.listed === null || !port.me().can("space_people", "update") ? null : <Btn kind="quiet" busy={busy} aria-label={t("pe.takeOffNamed", { space: s.name })} onClick={() => void run(() => takeOffList(port, s.listed!), () => tell(t("pe.takenOff", { name, space: s.name })))}>{t("pe.takeOff")}</Btn>}
            </li>
          ))}
        </ul>
      )}
      {failed}
      {onHand === null ? null : <Btn className="start" icon="plus" onClick={onHand}>{t("pe.a.hand")}</Btn>}
    </Block>
  );
}

function NoteBlock({ port, admissionId, note, name }: { port: TeamPort; admissionId: string; note: string | null; name: string }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  const [text, setText] = useState(note ?? "");
  return (
    <Block title={t("pe.notes")}>
      <TextBox className="pe-mid" label={t("pe.notesOnly")} hint={t("pe.notesAsk", { name })} value={text} rows={2} maxLength={NOTE_MOST} onChange={(e) => setText(e.target.value)} />
      {failed}
      <Btn className="start" busy={busy} disabled={text.trim() === (note ?? "")} onClick={() => void run(() => saveNote(port, admissionId, text), () => tell(t("pe.saved")))}>{t("pe.notesSave")}</Btn>
    </Block>
  );
}

/** The account was deleted: what is left is what tax law keeps. */
function Former({ port, one }: { port: TeamPort; one: OneMember }) {
  const { t } = useI18n();
  const when = useMoment(port);
  return (
    <>
      <div className="pe-head">
        <FacePic port={port} name={null} picture={null} size={112} />
        <div><h1 className="h1">{t("pe.former")}</h1>{one.admission?.leftAt == null ? null : <p className="mu" style={{ fontSize: 18, marginTop: 4 }}>{t("pe.leftOn", { when: when(one.admission.leftAt) })}</p>}</div>
      </div>
      <div className="col" style={{ maxWidth: 760, gap: 36 }}>
        <Note title={t("pe.deleted")}>{t(one.payments.length > 0 ? "pe.deletedKept" : "pe.deletedAll")}</Note>
        {one.payments.length === 0 ? null : <Block title={t("pe.payments")}><Payments list={one.payments} late={false} /></Block>}
      </div>
    </>
  );
}
