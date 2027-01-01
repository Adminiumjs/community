/** Somebody who asked and is not in: still read, refused, banned or gone. Each reads what became of them, and what stays theirs. */
import { useState } from "react";

import { hrefOf } from "../../../../app/address.ts";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, Go } from "../../../../components/ui.tsx";
import type { Community, Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { LET_IN_MS, readRequest } from "../../../../data/join/joining.ts";
import { goesOn, lastDay, mayRunOn, readHeld } from "../../../../data/join/membership.ts";
import { readTeam } from "../../../../data/join/offer.ts";
import { forgetWanted } from "../../../../data/join/wanted.ts";
import { leaveForGood } from "../../../../data/core/leave.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { go, say, signOut } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { DownloadData } from "../../../member/account/parts/DownloadData.tsx";
import { ProofSheet, wantsProof } from "../../../member/account/parts/Proof.tsx";
import { useNames } from "../../pay/parts/useNames.ts";
import { CodeUsed, Slow } from "./JoinForm.tsx";

export function Stands({ port, community, me }: { port: MemberPort; community: Community; me: Me }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useAsync(async () => {
    const [request, team] = await Promise.all([readRequest(port), readTeam(port).catch(() => [])]);
    return { request, team };
  }, [port, me.standing]);
  const names = useNames(read.status === "ready" ? read.value.team : []);
  const [deleting, setDeleting] = useState(false);
  if (read.status === "error") return <><h1 className="vh">{community.name}</h1><Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <><h1 className="vh">{community.name}</h1><Loading /></>;
  const { request } = read.value;
  const sheet = deleting ? <TakeBack port={port} email={me.email ?? ""} onClose={() => setDeleting(false)} /> : null;
  if (me.standing === "banned") return <Banned port={port} community={community} />;
  if (me.standing === "refused")
    return (
      <>
        <h1 className="h1">{t("jn.notNow")}</h1>
        {request?.note == null ? <p className="jn-lead">{t("jn.notNowPlain")}</p> : <p className="jn-lead">{t("jn.wrote")} <q dir="auto">{request.note}</q></p>}
        <Note title={t("jn.weKept")}>{request?.keptUntil == null ? t("jn.weKeptSub") : t("jn.weKeptUntil", { day: f.day(request.keptUntil) })}</Note>
        <div className="row wrap">
          <Btn onClick={() => setDeleting(true)}>{t("jn.deleteNow")}</Btn>
          <Btn kind="quiet" onClick={() => go("messages")}>{t("nav.writeToTeam")}</Btn>
        </div>
        {sheet}
      </>
    );
  if (me.standing === "applied") {
    // Anybody may join and nobody has written it down yet; or a link that let nobody in.
    if (request?.way === "open" && community.joining === "open") return <Slow />;
    if (request?.way === "invitation" && port.now() - Date.parse(request.askedAt ?? "") < LET_IN_MS) return <Slow />;
    if (request?.way === "invitation") return <><CodeUsed names={names.or} /><Mine request={request} /><Back onPress={() => setDeleting(true)} />{sheet}</>;
    return (
      <>
        <h1 className="h1 jn-mid">{t("jn.stillRead")}</h1>
        <p className="jn-lead">{request?.askedAt == null ? "" : `${t("jn.askedOn", { day: f.day(request.askedAt) })} `}{t("jn.stillReadSub", { names: names.or })}</p>
        <Mine request={request} />
        <Back onPress={() => setDeleting(true)} />
        {sheet}
      </>
    );
  }
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.youLeft", { name: community.name })}</h1>
      <p className="jn-lead">{t("jn.youLeftSub")}</p>
      <div className="row wrap">
        <Btn onClick={() => go("messages")}>{t("nav.writeToTeam")}</Btn>
        <Btn onClick={() => go("account")}>{t("jn.account")}</Btn>
      </div>
    </>
  );
}
const Mine = ({ request }: { request: Awaited<ReturnType<typeof readRequest>> }) => {
  const { t } = useI18n();
  if (request === null || request.answers.length === 0) return null;
  return (
    <section className="card pad col">
      <h2 className="s mu" style={{ fontFamily: "inherit", fontWeight: 400, letterSpacing: 0 }}>{t("jn.youWrote")}</h2>
      {request.answers.map((a, i) => <div key={i}><p className="s su" dir="auto">{a.question}</p><p className="p" dir="auto">{a.answer}</p></div>)}
    </section>
  );
};
const Back = ({ onPress }: { onPress: () => void }) => {
  const { t } = useI18n();
  return <Btn kind="quiet" className="start" style={{ marginInlineStart: -12 }} onClick={onPress}>{t("jn.takeBack")}</Btn>;
};
/** Taking a request back is deleting the account: nothing else holds it. Said before it is done. */
function TakeBack({ port, email, onClose }: { port: MemberPort; email: string; onClose: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [asks, setAsks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gone = async () => {
    const left = await leaveForGood(port, "take");
    if (!left.may) {
      setAsks(false);
      setError(t("jn.firstEnd"));
      return;
    }
    forgetWanted();
    await signOut(false).catch(() => undefined);
    say(t("jn.gone"));
  };
  const press = async () => {
    setBusy(true);
    setError(null);
    await gone().catch((cause: unknown) => (wantsProof(cause) ? setAsks(true) : setError(t("tk.other"))));
    setBusy(false);
  };
  if (asks) return <ProofSheet port={port} email={email} title={t("jn.codeFirst")} act={t("jn.deleteAll")} danger onProved={gone} onClose={onClose} />;
  return (
    <Sheet title={t("jn.takeBackAsk")} onClose={onClose} foot={<><Btn kind="danger" busy={busy} onClick={() => void press()}>{t("jn.deleteAll")}</Btn><Btn onClick={onClose}>{t("jn.keepIt")}</Btn></>}>
      <p>{t("jn.takeBackSub")}</p>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
    </Sheet>
  );
}
/** Out for good. The decision, the contract and the data stay theirs. */
function Banned({ port, community }: { port: MemberPort; community: Community }) {
  const { t } = useI18n();
  const f = useFormat();
  const held = useAsync(() => readHeld(port).catch(() => []), [port]);
  const h = held.status === "ready" ? held.value.find((x) => x.mine.status !== "pending") : undefined;
  return (
    <>
      <h1 className="h1 jn-mid">{t("jn.outTitle")}</h1>
      <p className="jn-lead">{t("jn.outSub", { name: community.name })}</p>
      <section className="col">
        <h2 className="h2">{t("jn.outDecision")}</h2>
        <p>{t("jn.outDecisionSub")}</p>
        <Btn className="start" onClick={() => go("decisions")}>{t("nav.decisions")}</Btn>
      </section>
      {h === undefined ? null : (
        <section className="col">
          <h2 className="h2">{t("jn.outContract")}</h2>
          <p>{h.mine.status === "ended" ? t("jn.outEnded", { level: h.name, day: h.mine.endsAt === null ? "" : f.day(lastDay(h.mine.endsAt, port.zone)) }) : h.mine.endsAt !== null ? t(goesOn(h.mine, h.mine.endsAt) ? "jn.goesOn" : mayRunOn(h) ? "jn.endsOn" : "jn.outEnds", { level: h.name, day: f.day(lastDay(h.mine.endsAt, port.zone)) }) : t("jn.outRuns", { level: h.name })}{mayRunOn(h) ? ` ${t("jn.mayRunOn")}` : ""}</p>
          <p><Go href={hrefOf("membership")} onGo={() => go("membership")}>{t("jn.outReceipts")}</Go></p>
        </section>
      )}
      <section className="col">
        <h2 className="h2">{t("jn.yourData")}</h2>
        <p>{t("jn.yourDataSub")}</p>
        <div className="row wrap">
          <DownloadData port={port} />
          <Btn onClick={() => go("messages")}>{t("nav.writeToTeam")}</Btn>
          <Btn onClick={() => go("account")}>{t("jn.account")}</Btn>
        </div>
      </section>
      <Btn kind="quiet" icon="log-out" className="start" style={{ marginInlineStart: -12 }} onClick={() => void signOut(false)}>{t("jn.signOut")}</Btn>
    </>
  );
}
