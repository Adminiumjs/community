/** A code by mail, asked before something that can't be undone or that hands out everything: Adminium wants the mailbox proved minutes ago. */
import { useEffect, useRef, useState, type FormEvent } from "react";

import { signInProblem } from "../../../../app/SignIn.tsx";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Note } from "../../../../components/States.tsx";
import { Btn, TextField } from "../../../../components/ui.tsx";
import { Refused, type MemberPort } from "../../../../data/core/port.ts";
import { useI18n } from "../../../../i18n/index.tsx";

export const wantsProof = (error: unknown): boolean => error instanceof Refused && error.code === "PUBLIC_CODE_STEP_UP";

export function ProofSheet({ port, email, title, children, act, danger = false, onProved, onClose }: { port: MemberPort; email: string; title: string; children?: string; act: string; danger?: boolean; /** Runs with the mailbox proved; what it throws is said here. */ onProved: () => Promise<void>; onClose: () => void }) {
  const { t, rich, locale } = useI18n();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [proved, setProved] = useState(false);
  const sent = useRef(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    await work().catch((error: unknown) => setProblem(proved ? t("tk.other") : t(signInProblem(error))));
    setBusy(false);
  };
  const send = () => run(() => port.sendLink(email, locale));
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void send();
    // Once, when the sheet opens.
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!proved && !/^\d{6}$/.test(code.replace(/\s/g, ""))) return setProblem(t("signin.errCode"));
    void run(async () => {
      // A code works once: after it was taken, only what comes after it is tried again.
      if (!proved && !(await port.enter({ email, code }, false))) return setProblem(t("signin.wrong"));
      setProved(true);
      await onProved();
    });
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="col" style={{ gap: 18 }} noValidate onSubmit={submit}>
        <p>{rich("jn.codeWent", { email: <bdi>{email}</bdi> })}{children === undefined ? "" : ` ${children}`}</p>
        {proved ? null : <TextField label={t("signin.code")} className="num" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} />}
        {problem === null ? null : <Note tone="danger" icon="circle-alert" alert>{problem}</Note>}
        <div className="row wrap">
          <Btn type="submit" kind={danger ? "plain" : "primary"} className={danger ? "jn-danger" : undefined} busy={busy}>{act}</Btn>
          <Btn kind="quiet" disabled={busy || proved} onClick={() => void send()}>{t("signin.again")}</Btn>
          <Btn kind="quiet" onClick={onClose}>{t("jn.leaveIt")}</Btn>
        </div>
      </form>
    </Sheet>
  );
}
