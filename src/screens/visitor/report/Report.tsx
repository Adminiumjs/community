/** Saying from outside that something is wrong: no account, few questions, and what happens then. */
import { useRef, useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Note } from "../../../components/States.tsx";
import { Btn, Check, Go, TextBox, TextField } from "../../../components/ui.tsx";
import { isIn } from "../../../data/core/community.ts";
import { Refused } from "../../../data/core/port.ts";
import { decideBy, decideWithin, LINK_MOST, missingIn, NOTE_MOST, OUTSIDE, sendFromOutside, type Missing, type Reason } from "../../../data/order/reporting.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { OneOf } from "./parts.tsx";

/** The same reasons as inside, in the words of somebody who only looks in. */
const KIND: Partial<Record<Reason, MessageKey>> = { illegal: "or.why.illegal", intimate: "or.out.intimate", copyright: "or.out.copyright", about_me: "or.why.about_me", other: "or.why.other" };
const WRONG: Record<Missing, MessageKey> = { link: "or.out.errLink", reason: "or.out.errReason", note: "or.out.errNote", email: "or.out.errEmail", true: "or.out.errTrue" };

export default function Report({ port, community, me }: MemberScreenProps) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const [link, setLink] = useState("");
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [name, setName] = useState(me?.card?.name ?? me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [honest, setHonest] = useState(false);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "failed" | "many">("idle");
  const [sent, setSent] = useState<{ ref: string; by: string; email: string } | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const read = useAsync(() => decideWithin(port), [port]);
  const days = read.status === "ready" ? read.value : 7;
  const missing = missingIn({ link, reason, note, name, email, honest });
  const error = (of: Missing) => (tried && missing.includes(of) ? t(WRONG[of]) : null);
  const intimate = reason === "intimate";

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "busy") return;
    setTried(true);
    if (missing.length > 0 || reason === null) {
      setTimeout(() => page.current?.querySelector<HTMLElement>('[aria-invalid="true"] input, [aria-invalid="true"], [data-wrong] input')?.focus(), 0);
      return;
    }
    setState("busy");
    try {
      const ref = await sendFromOutside(port, { link, reason, note, name, email, language: locale });
      setSent({ ref, by: decideBy(port.now(), reason, days), email: email.trim() });
      window.scrollTo?.(0, 0);
      page.current?.querySelector<HTMLElement>("h1")?.focus();
    } catch (cause) {
      setState(cause instanceof Refused && (cause.status === 429 || cause.code === "PUBLIC_LIMIT_REACHED") ? "many" : "failed");
    }
  };

  if (sent !== null)
    return (
      <div className="m-main narrow" ref={page}>
        <section className="yellow or-sent col" role="status">
          <h1 tabIndex={-1}>{t("or.out.sent", { ref: sent.ref })}</h1>
          <p className="or-big">{t(intimate ? "or.out.byIntimate" : "or.out.by", { when: f.when(sent.by), day: f.day(sent.by) })}</p>
        </section>
        <p className="or-big">{sent.email === "" ? t("or.out.noAddress") : t("or.out.wrote", { email: sent.email })}</p>
        <p className="mu">{t("or.out.then")}</p>
        <Btn className="start" onClick={() => go("home")}>{community === null || community.name === "" ? t("nav.home") : t("or.out.home", { name: community.name })}</Btn>
      </div>
    );
  return (
    <div className="m-main" style={{ gap: 36 }} ref={page}>
      <div className="col" style={{ gap: 10 }}>
        <h1 className="or-huge">{t("or.out.title")}</h1>
        <p className="or-lead mu">{isIn(me) ? t("or.out.inside") : t("or.out.sub")}</p>
      </div>
      <div className="or-outside">
        <form className="or-form" noValidate onSubmit={(e) => void send(e)}>
          <TextField label={t("or.out.where")} hint={t("or.out.whereHint")} value={link} maxLength={LINK_MOST} dir="auto" error={error("link")} onChange={(e) => setLink(e.target.value)} />
          <OneOf name="kind" legend={t("or.out.what")} options={OUTSIDE.map((r) => ({ value: r, label: t(KIND[r]!) }))} value={reason} onPick={setReason} error={error("reason")} />
          <TextBox className="or-box" label={t("or.out.happened")} rows={4} value={note} maxLength={NOTE_MOST} {...(intimate ? { aside: t("or.out.leaveOut"), hint: t("or.out.noDetails") } : {})} error={error("note")} onChange={(e) => setNote(e.target.value)} />
          <div className="or-pair">
            <TextField label={t("or.out.name")} aside={t("or.out.leaveOut")} autoComplete="name" value={name} maxLength={80} dir="auto" onChange={(e) => setName(e.target.value)} />
            <TextField label={t("or.out.email")} type="email" autoComplete="email" dir="ltr" value={email} maxLength={254} {...(intimate ? { aside: t("or.out.leaveOut") } : {})} hint={t(intimate ? "or.out.emailIntimate" : "or.out.emailHint")} error={error("email")} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="col" style={{ gap: 4 }} {...(error("true") === null ? {} : { "data-wrong": "" })}>
            <Check checked={honest} onChange={setHonest} label={t("or.out.true")} sub={t("or.out.trueSub")} />
            {error("true") === null ? null : <p className="s b or-wrong" role="alert">{error("true")}</p>}
          </div>
          {state === "many" ? <Note tone="warn" title={t("or.out.many")} alert>{community?.email == null ? t("or.out.manyWait") : t("or.out.manySub", { email: community.email })}</Note> : null}
          {state === "failed" ? <Note tone="danger" icon="circle-alert" alert>{t("state.notSent")}</Note> : null}
          <Btn type="submit" kind="primary" large busy={state === "busy"} className="start" style={{ minWidth: 180 }}>{t("post.send")}</Btn>
          <p className="s mu">{t("or.out.data")} <Go href={hrefOf("legal", "privacy")} onGo={() => go("legal", "privacy")}>{t("legal.privacy")}</Go></p>
        </form>
        <aside className="col" style={{ gap: 20 }}>
          <section className="yellow"><p className="b" style={{ fontSize: 19 }}>{t("or.out.danger")}</p></section>
          <p className="mu">{t(days === 1 ? "or.out.promiseOne" : "or.out.promise", { n: days })}</p>
        </aside>
      </div>
    </div>
  );
}
