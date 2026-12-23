/**
 * Signing in: an address, then the link or the code Adminium sends to it. The first time is the same step. What the page says
 * never tells whether an address has an account.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Loading, Note } from "../components/States.tsx";
import { Btn, Go, TextField } from "../components/ui.tsx";
import { Refused } from "../data/core/port.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { app, go, refresh, useApp } from "../state/app.ts";
import { hrefOf } from "./address.ts";
import { keepWay, keptWay } from "./way.ts";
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

/** Staying signed in needs the person's own yes: two buttons alike, and neither is chosen for them. */
export function Stay({ busy, onPick }: { busy: boolean; onPick: (stay: boolean) => void }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t("signin.stayAsk")} className="col" style={{ gap: 8 }} data-stay="">
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(230px, 100%), 1fr))" }}>
        <Btn large disabled={busy} onClick={() => onPick(true)}>{t("signin.stay")}</Btn>
        <Btn large disabled={busy} onClick={() => onPick(false)}>{t("signin.once")}</Btn>
      </div>
      <p className="s mu">{t("signin.staySub")}</p>
    </div>
  );
}
/** Enter in the field of the code picks neither of the two: it leads to them. */
export const toStay = (e: FormEvent<HTMLFormElement>): void => {
  e.preventDefault();
  e.currentTarget.querySelector<HTMLButtonElement>("[data-stay] button")?.focus();
};

export default function SignIn({ port }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const { link, after, lapsed } = useApp((s) => s);
  const [step, setStep] = useState<"link" | "email" | "code">(link === null ? "email" : "link");
  const [email, setEmail] = useState(() => app.get().me?.email ?? "");
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  /** The link the page was opened with: taken out of the page's memory at once, and used by one of the two buttons. */
  const token = useRef(link);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    await work().catch((error: unknown) => setProblem(t(signInProblem(error))));
    setBusy(false);
  };
  const done = async () => {
    await refresh();
    app.set({ after: null, lapsed: false });
    const way = after ?? keptWay();
    keepWay(null);
    go(way?.view ?? "home", way?.rest ?? null);
  };
  useEffect(() => {
    if (link === null) return;
    // Opened again in the same page: another mail, another link.
    token.current = link;
    app.set({ link: null });
    setProblem(null);
    setStep("link");
  }, [link]);
  const open = (stay: boolean) => void run(async () => {
    if (token.current !== null && (await port.enter({ token: token.current }, stay).catch((error: unknown) => {
      // No answer is not a no: the same link again.
      if (!(error instanceof Refused)) throw error;
      return false;
    }))) return done();
    token.current = null;
    setStep("email");
    setProblem(t("signin.expired"));
  });
  const enter = (stay: boolean) => {
    if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) return setProblem(t("signin.errCode"));
    void run(async () => {
      if (await port.enter({ email, code }, stay)) await done();
      else setProblem(t("signin.wrong"));
    });
  };

  const send = () => run(async () => {
    await port.sendLink(email, locale);
    keepWay(after);
    setCode("");
    setStep("code");
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    if (step !== "email") return toStay(e);
    e.preventDefault();
    if (looksLikeEmail(email)) void send();
    else setProblem(t("signin.errEmail"));
  };
  const wrong = problem === null ? null : <Note tone="danger" icon="circle-alert" alert>{problem}</Note>;
  if (step === "link")
    return (
      <div className="col narrow" style={{ gap: 18 }}>
        <h1 className="h1">{t("signin.linkTitle")}</h1>
        <p className="p">{t("signin.linkSub")}</p>
        {wrong}
        <Stay busy={busy} onPick={open} />
        {busy ? <Loading /> : null}
      </div>
    );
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
          {wrong}
          <Stay busy={busy} onPick={enter} />
          <div className="row wrap">
            <Btn kind="quiet" onClick={() => void send()} disabled={busy}>{t("signin.again")}</Btn>
            <Btn kind="quiet" onClick={() => { setStep("email"); setProblem(null); }}>{t("signin.other")}</Btn>
          </div>
        </>
      )}
    </form>
  );
}
