/** Bringing people along: a list is looked at first, line by line, and nothing is written or sent before the press at the end. */
import { useMemo, useRef, useState } from "react";

import { teamHref } from "../../../app/address.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Back, Btn, Icon, Radio, SelectField, Table, Tag, TextBox, TextField } from "../../../components/ui.tsx";
import { str, yes } from "../../../data/core/rows.ts";
import { BASES, BATCHES_PAGE, forgetInvited, guess, LABEL_MOST, LINES_MOST, lookAt, NAMES_PAGE, NOTHING_SENT, parseList, readBatches, readInvited, sendInvitations, sendRest, tryOut, type Basis, type Batch, type Fault, type Matched, type Sheet as List } from "../../../data/people/invite.ts";
import { dayIn } from "../../../i18n/format.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { MAIL_WORDS } from "../../../manifest/mail-words/index.ts";
import { endInvitation } from "../../../data/run/start.ts";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, goTeam, tell } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import "../member/people.css";
import { Read, useSave } from "../settings/parts/shared.tsx";

const MOST_BYTES = 5 * 1024 * 1024;
export default function Import({ port }: TeamScreenProps) {
  const { t } = useI18n();
  const [list, setList] = useState<{ name: string; sheet: List } | null>(null);
  return (
    <Page title={t("team.import")}>
      <Back href={teamHref("members")} onGo={() => goTeam("members")}>{t("team.members")}</Back>
      {list === null ? <Choose onList={(name, sheet) => setList({ name, sheet })} /> : <Checked key={list.name + String(list.sheet.rows.length)} port={port} name={list.name} sheet={list.sheet} onOther={() => setList(null)} onDone={() => { setList(null); changed(); }} />}
      {list === null ? <Before port={port} /> : null}
    </Page>
  );
}

function Choose({ onList }: { onList: (name: string, sheet: List) => void }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState("");
  const [wrong, setWrong] = useState<MessageKey | null>(null);
  const take = async (file: File | undefined) => {
    if (file === undefined) return;
    if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) return setWrong("pe.im.notCsv");
    if (file.size > MOST_BYTES) return setWrong("pe.im.tooBig");
    const bytes = await file.arrayBuffer();
    // Older programs save in the letters of Western Europe.
    const text = (() => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); } })();
    look(file.name, text);
  };
  const look = (name: string, text: string) => {
    const sheet = parseList(text);
    if (sheet.rows.length === 0) return setWrong("pe.im.nothing");
    onList(name, sheet);
  };
  return (
    <div className="rn-form" style={{ maxWidth: 760 }}>
      <p style={{ fontSize: 19 }}>{t("pe.im.lead")}</p>
      <section className="card col" style={{ padding: "20px 22px", gap: 14 }}>
        <div className="row wrap between"><div><p className="b">{t("pe.im.file")}</p><p className="s mu">{t("pe.im.fileSub")}</p></div><Btn kind="primary" icon="file-up" onClick={() => input.current?.click()}>{t("pe.chooseFile")}</Btn></div>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
        <TextBox className="pe-mid" label={t("pe.im.paste")} hint={t("pe.im.pasteSub")} value={pasted} dir="ltr" onChange={(e) => setPasted(e.target.value)} />
        <Btn className="start" disabled={pasted.trim() === ""} onClick={() => look("", pasted)}>{t("pe.im.look")}</Btn>
        {wrong === null ? null : <Note tone="warn" icon="file-text" alert>{t(wrong)}</Note>}
      </section>
      <p className="mu">{t("pe.im.device")}</p>
    </div>
  );
}

const BASIS: Record<Basis, MessageKey> = { member_before: "pe.im.b.member_before", asked: "pe.im.b.asked", customer: "pe.im.b.customer" };
function Checked({ port, name, sheet, onOther, onDone }: { port: TeamPort; name: string; sheet: List; onOther: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [m, setM] = useState<Matched>(() => guess(sheet));
  const looked = useMemo(() => lookAt(sheet, m), [sheet, m]);
  const result = useAsync(async () => ({ of: looked, ...(await tryOut(port, looked)) }), [looked]);
  const about = useAsync(async () => ({ levels: (await port.rows("levels")).filter((l) => yes(l["active"])).map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "" })), settings: (await port.rows("settings", { most: 1 }))[0] ?? {} }), []);
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const [label, setLabel] = useState(() => (name === "" ? t("pe.im.label", { day: f.day(today) }) : name.replace(/\.[^.]+$/, "")).slice(0, LABEL_MOST));
  const [levelId, setLevelId] = useState("");
  const [basis, setBasis] = useState<Basis | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [done, setDone] = useState(0);
  const sending = useRef(NOTHING_SENT());
  const options = [{ value: "-1", label: t("pe.im.noColumn") }, ...sheet.columns.map((c, i) => ({ value: String(i), label: c === "" ? t("pe.im.column", { n: i + 1, like: (sheet.rows[0]?.cells[i] ?? "").slice(0, 40) }) : c }))];
  const pick = (part: keyof Matched, what: MessageKey) => <SelectField label={t(what)} value={String(m[part])} disabled={sending.current.invitationId !== null} onPick={(v) => setM({ ...m, [part]: Number(v) })} options={part === "email" ? options.slice(1) : options} />;
  if (result.status === "error" || about.status === "error") return <Offline onRetry={() => { result.reload(); about.reload(); }} />;
  if (result.status === "loading" || about.status === "loading" || result.value.of !== looked) return <Loading />;
  const ready = result.value.ready;
  const n = ready.length;
  const mails = yes(about.value.settings["mails_on"]);
  const send = async () => {
    if (basis === null || state === "busy") return;
    setState("busy");
    try {
      await sendInvitations(port, ready, { label, levelId: levelId === "" ? null : levelId, basis }, sending.current, setDone);
      tell(t(n === 1 ? "pe.im.sentOne" : "pe.im.sent", { n }));
      onDone();
    } catch {
      setState("failed");
    }
  };
  const reason = (x: Fault): string => {
    switch (x.is) {
      case "empty": return t("pe.im.f.empty");
      case "none": return t("pe.im.f.none", { typed: x.typed.slice(0, 60) });
      case "wrong": return t("pe.im.f.wrong", { typed: x.typed.slice(0, 80) });
      case "twice": return t("pe.im.f.twice", { line: x.line });
      case "invited": return x.at === null ? t("pe.im.f.invited") : t("pe.im.f.invitedOn", { day: f.day(x.at) });
      default: return t(`pe.im.f.${x.is}`);
    }
  };
  const faults = result.value.faults;
  return (
    <div className="pe-import">
      <div className="rn-form">
        <section className="card row wrap between" style={{ padding: "16px 20px", gap: 12 }}>
          <span className="row" style={{ gap: 12, minWidth: 0 }}><Icon name="file-text" size={24} /><span style={{ overflowWrap: "anywhere" }}><b className="b"><bdi>{name === "" ? t("pe.im.pasted") : name}</bdi></b><br /><span className="s mu num">{t(sheet.rows.length === 1 ? "pe.im.lineOne" : "pe.im.lines", { n: sheet.rows.length })}{sheet.columns.some((c) => c !== "") ? ` · ${sheet.columns.filter((c) => c !== "").join(", ").slice(0, 160)}` : ""}</span></span></span>
          <Btn onClick={onOther} disabled={state === "busy"}>{t("pe.otherFile")}</Btn>
        </section>
        {sheet.cut > 0 ? <Note tone="warn">{t("pe.im.cut", { n: LINES_MOST, more: sheet.cut })}</Note> : null}
        {sheet.columns.length < 2 ? null : <div className="rn-three">{pick("email", "pe.im.c.email")}{pick("name", "pe.im.c.name")}{pick("surname", "pe.im.c.surname")}</div>}
        {n === 0 ? <Note title={t("pe.im.nobody")}>{t("pe.im.nobodySub")}</Note> : (
          <>
            <Table label={t("pe.im.first")} rows={ready.slice(0, 3)} keyOf={(r) => r.email} columns={[{ head: t("pe.im.c.email"), cell: (r) => <bdi style={{ overflowWrap: "anywhere" }}>{r.email}</bdi> }, { head: t("pe.im.c.name"), cell: (r) => (r.name === null ? <span className="mu">{t("pe.im.noName")}</span> : <bdi>{r.name}</bdi>) }]} />
            {n > 3 ? <p className="s mu" style={{ marginTop: -10 }}>{t("pe.im.andSo", { n: n - 3 })}</p> : null}
            <fieldset className="rn-set col" style={{ gap: 2 }}>
              <legend style={{ fontSize: 22, fontFamily: "var(--font-heading)" }}>{t("pe.im.why")}</legend>
              {BASES.map((b) => <Radio key={b} name="basis" checked={basis === b} onChange={() => setBasis(b)} label={t(BASIS[b])} />)}
              <p style={{ marginTop: 6 }} id="im-why">{basis === null ? <b className="b">{t("pe.im.choose")} </b> : null}<span className="s mu">{t("pe.im.whyNone")}</span></p>
            </fieldset>
            <div className="rn-pair">
              <TextField label={t("pe.im.called")} hint={t("pe.im.calledSub")} value={label} maxLength={LABEL_MOST} dir="auto" onChange={(e) => setLabel(e.target.value)} />
              {about.value.levels.length === 0 ? null : <SelectField label={t("pe.im.level")} hint={t("pe.im.levelSub")} value={levelId} onPick={setLevelId} options={[{ value: "", label: t("pe.im.levelNone") }, ...about.value.levels.map((l) => ({ value: l.id, label: l.name }))]} />}
            </div>
            <Letter community={str(about.value.settings["name"]) ?? ""} />
            <p style={{ fontSize: 18 }}>{t("pe.im.once")}</p>
            {mails ? null : <Note tone="warn" icon="mail">{t("pe.im.mailsOff")}</Note>}
            {state === "failed" ? <Note tone="danger" icon="circle-alert" alert>{sending.current.sent.size === 0 ? t("state.notSent") : t("pe.im.stopped", { n: sending.current.sent.size, total: n })}</Note> : null}
            <div className="row wrap"><Btn kind="primary" large icon="send" busy={state === "busy"} disabled={basis === null || !mails || label.trim() === ""} {...(basis === null ? { "aria-describedby": "im-why" } : {})} onClick={() => void send()}>{t(n === 1 ? "pe.im.sendOne" : "pe.im.send", { n })}</Btn>{state === "busy" ? <span className="mu num" role="status">{t("pe.im.going", { n: done, total: n })}</span> : null}</div>
          </>
        )}
      </div>
      <section className="col" style={{ gap: 12, minWidth: 0 }}>
        <h2 className="h3">{faults.length === 0 ? t("pe.im.allGood") : t(faults.length === 1 ? "pe.im.leftOne" : "pe.im.left", { n: faults.length })}</h2>
        {faults.length === 0 ? null : <Table label={t("pe.im.faults")} rows={faults.slice(0, 200)} keyOf={(x) => String(x.line)} columns={[{ head: t("pe.im.line"), cell: (x) => <span className="num">{x.line}</span> }, { head: t("pe.im.whatWrong"), cell: (x) => <><span style={{ overflowWrap: "anywhere" }}>{reason(x.fault)}</span>{x.fault.is === "empty" || x.fault.is === "none" || x.fault.is === "wrong" ? null : <><br /><bdi className="s mu" style={{ overflowWrap: "anywhere" }}>{x.email}</bdi></>}</> }]} />}
        {faults.length > 200 ? <p className="s mu">{t("pe.im.andSo", { n: faults.length - 200 })}</p> : null}
      </section>
    </div>
  );
}
/** What each of them gets, word for word, but for the language: that is the community's. */
function Letter({ community }: { community: string }) {
  const { t, locale } = useI18n();
  const words = (MAIL_WORDS[locale as keyof typeof MAIL_WORDS] ?? MAIL_WORDS["en-US"])!.mail.invited;
  const say = (s: string) => s.replaceAll("{COMMUNITY}", community);
  return <details className="pe-letter"><summary>{t("pe.im.letter")}</summary><div className="card col" style={{ padding: "16px 20px", gap: 8 }}><p className="b">{say(words.s)}</p>{words.b.map((p) => <p key={p}>{say(p)}</p>)}<p className="b" style={{ textDecoration: "underline" }}>{words.button}</p></div></details>;
}

const STATES: Record<string, MessageKey> = { ready: "pe.im.s.ready", sent: "pe.im.s.sent", joined: "pe.im.s.joined", stopped: "pe.im.s.stopped" };
function Before({ port }: { port: TeamPort }) {
  const { t } = useI18n();
  const [most, setMost] = useState(BATCHES_PAGE);
  return (
    <Read read={() => readBatches(port, most)} on={[most]}>
      {({ batches, more }) => (batches.length === 0 && !more ? null : (
        <section className="col" style={{ gap: 12, maxWidth: 900 }}>
          <h2 className="h2">{t("pe.im.before")}</h2>
          <p className="mu">{t("pe.im.kept")}</p>
          <ul>{batches.map((b) => <BatchLine key={b.id} port={port} batch={b} />)}</ul>
          {more ? <Btn className="start" onClick={() => setMost(most + BATCHES_PAGE)}>{t("pe.more")}</Btn> : null}
        </section>
      ))}
    </Read>
  );
}
function BatchLine({ port, batch: b }: { port: TeamPort; batch: Batch }) {
  const { t } = useI18n();
  const f = useFormat();
  const { run, busy, failed } = useSave();
  const [open, setOpen] = useState(false);
  const me = port.me();
  return (
    <li className="rn-line">
      <div className="row wrap between" style={{ gap: 12 }}>
        <div><b className="rn-name"><bdi>{b.label}</bdi></b>{b.works ? null : <> <Tag>{t("pe.im.over")}</Tag></>}<br /><span className="s mu num">{f.day(b.at)} · {t("pe.im.counts", { n: b.total - b.ready, joined: b.joined })}{b.level === null ? "" : ` · ${b.level}`}</span></div>
        <span className="row wrap" style={{ gap: 6 }}>
          {b.ready > 0 && me.can("invite_list", "update") ? <Btn kind="primary" busy={busy} onClick={() => void run(() => sendRest(port, b), () => tell(t(b.ready === 1 ? "pe.im.sentOne" : "pe.im.sent", { n: b.ready })))}>{t(b.ready === 1 ? "pe.im.sendOne" : "pe.im.sendRest", { n: b.ready })}</Btn> : null}
          {b.works && me.can("invitations", "update") ? <Btn busy={busy} onClick={() => void run(() => endInvitation(port, b.id), () => tell(t("pe.im.ended")))}>{t("pe.im.end")}</Btn> : null}
        </span>
      </div>
      {failed}
      <details className="pe-letter" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{t("pe.im.who")}</summary>
        {open ? <OnIt port={port} batch={b.id} /> : null}
      </details>
    </li>
  );
}
function OnIt({ port, batch }: { port: TeamPort; batch: string }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  const [most, setMost] = useState(NAMES_PAGE);
  return (
    <Read read={() => readInvited(port, batch, most)} on={[most]}>
      {({ people, total }) => (
        <>
          <ul className="pe-invited">
            {people.map((p) => <li key={p.id}><span><bdi>{p.email}</bdi> <span className="s mu">{t(STATES[p.state] ?? "pe.im.s.sent")}</span></span>{port.me().can("invite_list", "delete") ? <Btn kind="quiet" busy={busy} aria-label={t("pe.im.forgetNamed", { email: p.email })} onClick={() => void run(() => forgetInvited(port, p.id), () => tell(t("pe.im.forgotten")))}>{t("pe.im.forget")}</Btn> : null}</li>)}
          </ul>
          {failed}
          {total > people.length ? <Btn onClick={() => setMost(most + NAMES_PAGE)}>{t("pe.more")}</Btn> : null}
        </>
      )}
    </Read>
  );
}
