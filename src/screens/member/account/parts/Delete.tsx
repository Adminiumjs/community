/** Deleting one's account: refused while a membership runs, and then by a code, as nothing brings it back. */
import { useState } from "react";

import { LEAVING_CHOICE } from "../../../../app/features.ts";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Back, Btn, Radio } from "../../../../components/ui.tsx";
import { hrefOf } from "../../../../app/address.ts";
import type { Me } from "../../../../data/core/community.ts";
import { mayLeave, type MayLeave } from "../../../../data/core/leave.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { hand } from "../../../../data/join/handover.ts";
import { leave, type Posts } from "../../../../data/join/leaving.ts";
import { lastDay, readHeld, stands } from "../../../../data/join/membership.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { app, go, say } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { DownloadData } from "./DownloadData.tsx";
import { ProofSheet } from "./Proof.tsx";

export function Delete({ port, me, onKeep }: { port: MemberPort; me: Me; onKeep: () => void }) {
  const { t } = useI18n();
  const read = useAsync(async () => {
    const [may, held] = await Promise.all([mayLeave(port), readHeld(port).catch(() => [])]);
    return { may, level: held.find((h) => stands(h.mine))?.name ?? "", paid: held.some((h) => h.periods.some((p) => p.amount > 0)) };
  }, [port]);
  const [posts, setPosts] = useState<Posts>(null);
  const [tried, setTried] = useState(false);
  const [asks, setAsks] = useState(false);
  const [stopped, setStopped] = useState<MayLeave | null>(null);
  const top = (
    <>
      <Back href={hrefOf("account")} onGo={onKeep}>{t("jn.account")}</Back>
      <h1 className="h1 jn-mid">{t("jn.deleteTitle")}</h1>
    </>
  );
  if (read.status === "error") return <>{top}<Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <>{top}<Loading /></>;
  const may = stopped ?? read.value.may;
  if (!may.may) return <>{top}<Runs port={port} may={may} level={read.value.level} onKeep={onKeep} /></>;
  const on = () => {
    setTried(true);
    if (!LEAVING_CHOICE || posts !== null) setAsks(true);
  };
  const gone = async () => {
    const left = await leave(port, posts);
    if (!left.may) {
      setAsks(false);
      setStopped(left);
      return;
    }
    await port.signOut(false).catch(() => undefined);
    app.set({ me: null, spaces: [], news: 0, fresh: new Set(), after: null, lapsed: false });
    say(t("jn.gone"));
    go("home");
  };
  return (
    <>
      {top}
      {LEAVING_CHOICE ? (
        <fieldset className="col" style={{ gap: 10 }} {...(tried && posts === null ? { "aria-invalid": true } : {})}>
          <legend className="h2" style={{ marginBottom: 12 }}>{t("jn.whatPosts")}</legend>
          <Radio boxed name="posts" checked={posts === "take"} onChange={() => setPosts("take")} label={t("jn.takePosts")} sub={t("jn.takePostsSub")} />
          <Radio boxed name="posts" checked={posts === "leave"} onChange={() => setPosts("leave")} label={t("jn.leavePosts")} sub={t("jn.leavePostsSub")} />
          {tried && posts === null ? <p className="s b danger" role="alert">{t("jn.pickOne")}</p> : null}
          <p className="mu">{t("jn.picturesGo")}</p>
        </fieldset>
      ) : (
        <div className="col">
          <h2 className="h2">{t("jn.whatPosts")}</h2>
          <p className="jn-lead">{t("jn.postsGo")}</p>
        </div>
      )}
      {read.value.paid ? <p className="mu">{t("jn.invoicesKept")}</p> : null}
      <div className="row"><DownloadData port={port} label={t("jn.loadFirst")} /></div>
      <div className="row wrap">
        <Btn kind="primary" onClick={on}>{t("jn.sendCode")}</Btn>
        <Btn onClick={onKeep}>{t("jn.keepAccount")}</Btn>
      </div>
      {asks ? <ProofSheet port={port} email={me.email ?? ""} title={t("jn.typeCodeTitle")} act={t("jn.deleteAccount")} danger onProved={gone} onClose={() => setAsks(false)}>{t("jn.noWayBack")}</ProofSheet> : null}
    </>
  );
}
/** A contract still runs: which, until when, and the way to end it. */
function Runs({ port, may, level, onKeep }: { port: MemberPort; may: Extract<MayLeave, { may: false }>; level: string; onKeep: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const day = may.until === null ? null : f.day(lastDay(may.until, port.zone));
  const cancel = () => {
    hand({ what: "cancel" });
    go("membership");
  };
  if (may.why === "ends-later")
    return (
      <>
        <Note icon="info" title={day === null ? t("jn.stillRuns") : t("jn.deleteFrom", { day })}>{day === null ? null : t("jn.paidUntil", { level, day })}</Note>
        <div className="row wrap"><DownloadData port={port} /><Btn kind="quiet" onClick={onKeep}>{t("jn.keepAccount")}</Btn></div>
      </>
    );
  if (may.why === "starting")
    return (
      <>
        <Note icon="info" title={t("jn.payOpen")}>{t("jn.payOpenSub")}</Note>
        <div className="row wrap"><Btn onClick={() => go("membership")}>{t("nav.membership")}</Btn><Btn kind="quiet" onClick={onKeep}>{t("jn.keepAccount")}</Btn></div>
      </>
    );
  return (
    <>
      <Note icon="info" title={t("jn.firstEndLevel", { level })}>{may.why === "starts-later" ? t("jn.notBegun") : day === null || Date.parse(may.until!) <= port.now() ? t("jn.firstEndSub") : t("jn.renewsOn", { day })}</Note>
      <div className="row wrap"><Btn kind="primary" onClick={cancel}>{t("jn.cancelLevel", { level })}</Btn><Btn onClick={onKeep}>{t("jn.keepAccount")}</Btn></div>
    </>
  );
}
