/** "Come in": a name, being an adult, the house rules, the team's questions. Nothing is ticked or answered for anybody. */
import { useEffect, useRef, useState, type FormEvent } from "react";

import { WEEKLY_MAIL } from "../../../../app/features.ts";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Check, TextBox, TextField } from "../../../../components/ui.tsx";
import type { Community, Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { join, nameProblem, type Joined } from "../../../../data/join/joining.ts";
import { readQuestions, readRules, readTeam } from "../../../../data/join/offer.ts";
import { codeOf, forgetWanted, wanted } from "../../../../data/join/wanted.ts";
import { firstOf } from "../../../../data/talk/names.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go, refresh, refreshMe } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { ProofSheet, wantsProof } from "../../../member/account/parts/Proof.tsx";
import { useTrouble } from "../../../member/post/parts/trouble-words.ts";
import { useNames } from "../../pay/parts/useNames.ts";
import { YellowTitle } from "./Side.tsx";

export function JoinForm({ port, community, me }: { port: MemberPort; community: Community; me: Me }) {
  const { t } = useI18n();
  const words = useTrouble();
  const kept = useRef(wanted(port.now())).current;
  const read = useAsync(async () => {
    const [rules, questions, team] = await Promise.all([readRules(port), readQuestions(port), readTeam(port).catch(() => [])]);
    return { rules, questions, team };
  }, [port]);
  const names = useNames(read.status === "ready" ? read.value.team : []);
  const [name, setName] = useState(me.name ?? "");
  const [adult, setAdult] = useState(false);
  const [keeps, setKeeps] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [weekly, setWeekly] = useState<boolean | null>(null);
  const [code, setCode] = useState(kept.code ?? "");
  /** The code Adminium did not take. */
  const [badCode, setBadCode] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Joined | "young" | null>(null);
  const [proof, setAsks] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const invited = kept.code !== null || community.joining === "invitation";
  const asks = community.joining === "approval" && !invited;

  // The account is gone, and the frame still shows somebody: whoever goes on from here is a visitor again.
  const isGone = useRef(false);
  isGone.current = done === "young";
  useEffect(() => () => {
    if (isGone.current) void refresh();
  }, []);

  if (done === "young")
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.forAdults", { name: community.name })}</h1>
        <p className="jn-lead" role="status">{t("jn.keptNothing")}</p>
      </>
    );
  if (done === "in") {
    const on = async () => {
      const { levelId } = kept;
      forgetWanted();
      await refreshMe();
      if (levelId !== null) go("pay", levelId);
      else go(community.freeJoining ? "home" : "levels");
    };
    return (
      <YellowTitle large title={t("jn.youreIn", { name: firstOf(name) ?? name })} action={<Btn kind="ink" large onClick={() => void on()}>{kept.levelId !== null ? t("jn.onToPay") : community.freeJoining ? t("jn.comeIn") : t("jn.pickLevel")}</Btn>}>
        <p className="jn-lead">{kept.levelId !== null ? t("jn.inPay") : community.freeJoining ? t("jn.inSub") : t("jn.inPick")}</p>
      </YellowTitle>
    );
  }
  if (done === "waiting") return <><YellowTitle title={t("jn.willLook", { names: names.or })}><p className="jn-lead">{t("jn.willWrite")}</p></YellowTitle><p className="mu">{t("jn.mayClose")}</p></>;
  if (done === "held") return <CodeUsed names={names.or} />;
  if (done === "slow") return <Slow />;
  if (read.status === "error") return <><h1 className="h1">{t("jn.comeInTitle")}</h1><Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <><h1 className="vh">{t("jn.comeInTitle")}</h1><Loading /></>;

  const { rules, questions } = read.value;
  const wrong = nameProblem(name);
  const open = questions.filter((q) => q.required && (answers[q.id] ?? "").trim() === "");
  const noCode = community.joining === "invitation" && codeOf(code) === null;
  const focusWrong = () => void setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-missing] input')?.focus(), 0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (wrong !== null || !adult || (rules !== null && !keeps) || open.length > 0 || noCode) {
      focusWrong();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const got = await join(port, me.id, { name, answers, rulesVersion: rules?.version ?? 0, code: codeOf(code), levelId: kept.levelId, weekly }, community.joining);
      if (got === "code") {
        setBadCode(codeOf(code));
        focusWrong();
      } else setDone(got);
    } catch (cause) {
      setError(words(troubleOf(cause, port.now())));
    }
    setBusy(false);
  };
  // The account was made a minute ago by the link: it goes again, and only then does the page say that nothing is kept.
  const forget = async () => {
    await port.forget();
    forgetWanted();
    setAsks(false);
    setDone("young");
  };
  const young = async () => {
    setBusy(true);
    setError(null);
    await forget().catch((cause: unknown) => (wantsProof(cause) ? setAsks(true) : setError(t("jn.youngFailed"))));
    setBusy(false);
  };
  const missing = (is: boolean) => (tried && is ? { "data-missing": "" } : {});
  return (
    <>
    {proof ? <ProofSheet port={port} email={me.email ?? ""} title={t("jn.codeFirst")} act={t("jn.deleteAll")} danger onProved={forget} onClose={() => setAsks(false)} /> : null}
    <form ref={form} className="col" style={{ gap: 26 }} noValidate onSubmit={(e) => void submit(e)}>
      <div className="col" style={{ gap: 8 }}>
        <h1 className="h1">{asks ? t("jn.aboutYou") : t("jn.comeInTitle")}</h1>
        {invited ? <p className="jn-lead">{t("jn.withInvite")}</p> : null}
      </div>
      {community.joining === "invitation" ? <TextField label={t("jn.code")} dir="ltr" value={code} maxLength={24} autoComplete="off" onChange={(e) => setCode(e.target.value)} hint={kept.code !== null ? t("jn.codeFromLink") : t("jn.codeHint")} error={tried && noCode ? t("jn.codeMissing") : badCode !== null && badCode === codeOf(code) ? t("jn.codeWrong") : undefined} /> : null}
      <TextField label={t("jn.name")} value={name} maxLength={60} autoComplete="name" dir="auto" onChange={(e) => setName(e.target.value)} hint={t("jn.nameHint")} error={tried && wrong !== null ? t(wrong === "missing" ? "jn.nameMissing" : "jn.nameDigits") : undefined} />
      <div {...missing(!adult)}>
        <Check checked={adult} onChange={setAdult} label={t("jn.adult")} />
        {tried && !adult ? <p className="s b danger" role="alert">{t("jn.adultMissing")}</p> : null}
        <Btn kind="quiet" onClick={() => void young()} disabled={busy} className="s">{t("jn.young")}</Btn>
      </div>
      {rules === null || rules.lines.length === 0 ? null : (
        <fieldset className="card pad col" style={{ gap: 10 }} {...missing(!keeps)}>
          <legend className="vh">{t("legal.houseRules")}</legend>
          <p className="b" aria-hidden="true">{t("legal.houseRules")}</p>
          <ol className="jn-ol" dir="auto">{rules.lines.map((l, i) => <li key={i}>{l}</li>)}</ol>
          <hr />
          <Check checked={keeps} onChange={setKeeps} label={t("jn.keepRules")} />
          {tried && !keeps ? <p className="s b danger" role="alert">{t("jn.rulesMissing")}</p> : null}
        </fieldset>
      )}
      {questions.map((q) => (
        <TextBox key={q.id} label={<span dir="auto">{q.question}</span>} aside={q.required ? undefined : t("jn.optional")} rows={2} maxLength={1000} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} hint={t("jn.whoReads", { names: names.and })} error={tried && open.includes(q) ? t("jn.answerMissing") : undefined} />
      ))}
      {community.weekly && WEEKLY_MAIL ? (
        <fieldset className="col" style={{ gap: 10 }}>
          <legend className="b" style={{ padding: 0, marginBottom: 10 }}>{t("jn.weekly")}</legend>
          <div className="row">
            {[true, false].map((v) => <Btn key={String(v)} aria-pressed={weekly === v} className="grow" onClick={() => setWeekly(v)}>{t(v ? "jn.yes" : "jn.no")}</Btn>)}
          </div>
        </fieldset>
      ) : null}
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <Btn kind="primary" large wide type="submit" busy={busy}>{asks ? t("jn.ask") : t("nav.join")}</Btn>
      {busy ? <p className="s mu" role="status">{t("jn.moment")}</p> : null}
    </form>
    </>
  );
}
/** An invitation that let nobody in. What was typed is with the team, so nobody has to ask again. */
export function CodeUsed({ names }: { names: string }) {
  const { t } = useI18n();
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.codeUsed")}</h1>
      <p className="jn-lead" role="status">{t("jn.codeUsedSub", { names })}</p>
      <div className="row wrap"><Btn onClick={() => go("messages")}>{t("nav.writeToTeam")}</Btn></div>
    </>
  );
}
export function Slow() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    await refreshMe();
    setBusy(false);
  };
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.slow")}</h1>
      <p className="jn-lead" role="status">{t("jn.slowSub")}</p>
      <div className="row wrap"><Btn icon="refresh-cw" busy={busy} onClick={() => void again()}>{t("jn.lookAgain")}</Btn></div>
    </>
  );
}
