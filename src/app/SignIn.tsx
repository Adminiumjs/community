/**
 * Signing in: an address, then the link or the code Adminium sends to it. The first time is the same step. What the page says
 * never tells whether an address has an account.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Loading, Note } from "../components/States.tsx";
import { Btn, Check, Go, TextField } from "../components/ui.tsx";
import { Refused } from "../data/core/port.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { app, go, refresh, useApp } from "../state/app.ts";
import { hrefOf } from "./address.ts";
import type { MemberScreenProps } from "./screens.ts";

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
/** "t…@example.com": enough to spot a typing mistake, not enough to read over a shoulder. */
const masked = (email: string) => email.trim().replace(/^(.)[^@]*/, "$1…");
/** How long a code and its link work, in minutes: Adminium's own. */
const MINUTES = 20;

/** What went wrong, in the page's words. A wrong and a used-up code sound alike. */
export function signInProblem(error: unknown): MessageKey {
  if (!(error instanceof Refused)) return "state.offlineSub";
  if (error.status === 429) return "signin.tooSoon";
  if (/LOCK/.test(error.code)) return "signin.locked";
  if (/MAIL/.test(error.code) && error.status >= 500) return "signin.noMail";
  return "signin.expired";
}

export default function SignIn({ port }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const { link, after, lapsed } = useApp((s) => s);
  const [step, setStep] = useState<"opening" | "email" | "code">(link === null ? "email" : "opening");
  const [email, setEmail] = useState(() => app.get().me?.email ?? "");
  const [code, setCode] = useState("");
  const [keep, setKeep] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const taken = useRef(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    await work().catch((error: unknown) => setProblem(t(signInProblem(error))));
    setBusy(false);
  };
  const done = async () => {
    await refresh();
    app.set({ after: null, lapsed: false });
    go(after?.view ?? "home", after?.rest ?? null);
  };
  useEffect(() => {
    if (link === null || taken.current) return;
    taken.current = true;
    app.set({ link: null });
    void run(async () => {
      if (await port.enter({ token: link }, false).catch(() => false)) return done();
      setStep("email");
      setProblem(t("signin.expired"));
    });
    // Once, for the link the page was opened with.
  }, [link]);

  const send = () => run(async () => {
    await port.sendLink(email, locale);
    setCode("");
    setStep("code");
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "email") {
      if (looksLikeEmail(email)) void send();
      else setProblem(t("signin.errEmail"));
    } else if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) setProblem(t("signin.errCode"));
    else
      void run(async () => {
        if (await port.enter({ email, code }, keep)) await done();
        else setProblem(t("signin.wrong"));
      });
  };
  if (step === "opening") return <Loading />;
  const wrong = problem === null ? null : <Note tone="danger" icon="circle-alert" alert>{problem}</Note>;
  return (
    <form className="col narrow" style={{ gap: 18 }} noValidate onSubmit={submit}>
      {step === "email" ? (
        <>
          <h1 className="h1">{t("nav.signIn")}</h1>
          {lapsed ? <Note tone="warn" icon="clock">{t("signin.lapsed")}</Note> : null}
          <p className="p">{t("signin.sub")}</p>
          <TextField label={t("signin.email")} type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          {wrong}
          <Btn kind="primary" type="submit" busy={busy} className="start">{t("signin.send")}</Btn>
          <p className="s mu">
            {t("signin.privacy")} <Go href={hrefOf("legal", "privacy")} onGo={() => go("legal", "privacy")}>{t("legal.privacy")}</Go>
          </p>
        </>
      ) : (
        <>
          <h1 className="h1">{t("signin.sentTitle")}</h1>
          <p className="p" role="status">{rich("signin.sentSub", { email: masked(email), n: MINUTES })}</p>
          <TextField label={t("signin.code")} className="num" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} />
          <Check checked={keep} onChange={setKeep} label={t("signin.keep")} sub={t("signin.keepSub")} />
          {wrong}
          <div className="row wrap">
            <Btn kind="primary" type="submit" busy={busy}>{t("nav.signIn")}</Btn>
            <Btn kind="quiet" onClick={() => void send()} disabled={busy}>{t("signin.again")}</Btn>
            <Btn kind="quiet" onClick={() => { setStep("email"); setProblem(null); }}>{t("signin.other")}</Btn>
          </div>
        </>
      )}
    </form>
  );
}
