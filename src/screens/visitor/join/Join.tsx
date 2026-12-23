/** Joining, from the first step: an address, the link, and then who they are. A link from an invitation brings its code along. */
import { useEffect, useRef, useState, type FormEvent } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { signInProblem, Stay, toStay } from "../../../app/SignIn.tsx";
import { Note } from "../../../components/States.tsx";
import { Btn, Go, TextField } from "../../../components/ui.tsx";
import { isIn, type Community } from "../../../data/core/community.ts";
import { Refused, type MemberPort } from "../../../data/core/port.ts";
import { noOrder, readShop } from "../../../data/join/offer.ts";
import { codeOf, want, wanted } from "../../../data/join/wanted.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go, refresh } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { doorOf, NotOpen } from "../offer/Offer.tsx";
import { JoinForm } from "./parts/JoinForm.tsx";
import { OneColumn, YellowTitle } from "./parts/Side.tsx";
import { Stands } from "./parts/Stands.tsx";

/** The code of the link this page was opened with, from the address or from `?code=`; taken out of the address once. */
function useLinkCode(port: MemberPort, rest: string | null): void {
  const taken = useRef(false);
  if (taken.current) return;
  taken.current = true;
  const asked = new URLSearchParams(window.location.search);
  const code = codeOf(asked.get("code") ?? rest);
  if (code !== null) want({ code }, port.now());
  if (asked.has("code")) {
    asked.delete("code");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${asked.size === 0 ? "" : `?${String(asked)}`}${window.location.hash}`);
  }
}
export default function Join({ port, community, me, rest }: MemberScreenProps) {
  const { t } = useI18n();
  useLinkCode(port, rest);
  // Whoever begins here as somebody new stays with this form: being let in while it stands must not take its last page away.
  const begun = useRef(me?.standing === "new");
  if (me?.standing === "new") begun.current = true;
  if (me === null) return <OneColumn community={community}><Address port={port} community={community} /></OneColumn>;
  if (begun.current) return <OneColumn community={community}><JoinForm port={port} community={community} me={me} /></OneColumn>;
  if (!isIn(me)) return <OneColumn community={community}><Stands port={port} community={community} me={me} /></OneColumn>;
  return (
    <OneColumn community={community}>
      <h1 className="h1 jn-mid">{t("jn.already")}</h1>
      <div className="row wrap">
        <Btn kind="primary" onClick={() => go("home")}>{t("nav.home")}</Btn>
        <Btn onClick={() => go("levels")}>{t("nav.levels")}</Btn>
      </div>
    </OneColumn>
  );
}
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
function Address({ port, community }: { port: MemberPort; community: Community }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const [code, setCode] = useState(() => wanted(port.now()).code ?? "");
  const [fromLink] = useState(code !== "");
  const [email, setEmail] = useState("");
  const [six, setSix] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ at: "email" | "code" | "six" | "page"; text: string } | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const needsCode = community.joining === "invitation";
  const shop = useAsync(() => readShop(port), [port]);
  useEffect(() => {
    if (sent) top.current?.focus();
  }, [sent]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      if (error instanceof Refused && error.status === 429 && (error.retryAfter ?? 0) > 120) setUntil(new Date(port.now() + (error.retryAfter! + 59) * 1000).toISOString());
      else setProblem({ at: "page", text: t(signInProblem(error)) });
    }
    setBusy(false);
  };
  const send = () => run(async () => {
    if (codeOf(code) !== null) want({ code: codeOf(code) }, port.now());
    await port.sendLink(email, locale);
    setSix("");
    setSent(true);
  });
  const first = (e: FormEvent) => {
    e.preventDefault();
    if (needsCode && codeOf(code) === null) setProblem({ at: "code", text: t("jn.codeMissing") });
    else if (!looksLikeEmail(email)) setProblem({ at: "email", text: t("signin.errEmail") });
    else void send();
  };
  const second = (stay: boolean) => {
    if (!/^\d{6}$/.test(six.replace(/\s/g, ""))) return setProblem({ at: "six", text: t("signin.errCode") });
    void run(async () => {
      if (await port.enter({ email, code: six }, stay)) await refresh();
      else setProblem({ at: "six", text: t("signin.wrong") });
    });
  };
  const wrong = problem?.at === "page" ? <Note tone="danger" icon="circle-alert" alert>{problem.text}</Note> : null;
  if (until !== null)
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.tooMany")}</h1>
        <p className="jn-lead" role="alert">{t("jn.tooManySub", { time: f.time(until) })}</p>
        <div className="row wrap"><Btn onClick={() => setUntil(null)}>{t("jn.gotIt")}</Btn></div>
      </>
    );
  // Said before they type an address, not after they are in and find nothing.
  if (!sent && shop.status === "ready" && doorOf(community, null, shop.value.levels.some((l) => noOrder(shop.value, l) === null), false) === "shut") return <NotOpen community={community} page />;
  if (sent)
    return (
      <div ref={top} tabIndex={-1} className="col" style={{ gap: 22, outline: "none" }}>
        <YellowTitle title={t("jn.sent")}><p>{rich("jn.sentTo", { email: <bdi>{email.trim()}</bdi> })}</p></YellowTitle>
        <p className="mu">{t("jn.spam")}</p>
        {codeOf(code) === null ? null : <p>{rich("jn.takeCode", { code: <b className="b num" dir="ltr">{codeOf(code)}</b> })}</p>}
        <form className="col" style={{ gap: 14 }} noValidate onSubmit={toStay}>
          <TextField label={t("jn.six")} className="num" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={7} value={six} onChange={(e) => setSix(e.target.value.replace(/[^\d ]/g, ""))} error={problem?.at === "six" ? problem.text : undefined} />
          <Stay busy={busy} onPick={second} />
        </form>
        {wrong}
        <div className="row wrap">
          <Btn disabled={busy} onClick={() => void send()}>{t("signin.again")}</Btn>
          <Btn kind="quiet" onClick={() => setSent(false)}>{t("signin.other")}</Btn>
        </div>
      </div>
    );
  return (
    <form className="col" style={{ gap: 26 }} noValidate onSubmit={first}>
      <div className="col" style={{ gap: 8 }}>
        <h1 className="h1">{t("jn.joinTitle", { name: community.name })}</h1>
        <p className="jn-lead">{t("jn.joinSub")}</p>
      </div>
      {needsCode || fromLink ? <TextField label={t("jn.code")} dir="ltr" value={code} maxLength={24} autoComplete="off" readOnly={fromLink && !needsCode} onChange={(e) => setCode(e.target.value)} hint={t(fromLink ? "jn.codeFromLink" : "jn.codeHint")} error={problem?.at === "code" ? problem.text : undefined} /> : null}
      <TextField label={t("signin.email")} type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} error={problem?.at === "email" ? problem.text : undefined} />
      {wrong}
      <Btn kind="primary" large type="submit" busy={busy} className="start">{t("jn.sendLink")}</Btn>
      <p className="s mu">{t("jn.mailUse")} <Go href={hrefOf("legal", "privacy")} onGo={() => go("legal", "privacy")}>{t("legal.privacy")}</Go></p>
    </form>
  );
}
