/** Changes to what somebody bought: what changes, from when, and that a change for the worse lets them leave. */
import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Go } from "../../../components/ui.tsx";
import { readNotices, type Notice } from "../../../data/join/account.ts";
import { hand } from "../../../data/join/handover.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { You } from "./parts/You.tsx";

export default function Notices({ port, me }: MemberScreenProps) {
  const { t } = useI18n();
  const read = useAsync(() => readNotices(port), [port, me?.id]);
  if (me === null) return null;
  const today = new Date(port.now()).toISOString().slice(0, 10);
  return (
    <You me={me} on="membership">
      <h1 className={read.status === "ready" && read.value.length > 0 ? "vh" : "h1 jn-mid"}>{t("nav.notices")}</h1>
      {read.status === "error" ? <Offline onRetry={read.reload} /> : read.status === "loading" ? <Loading /> : read.value.length === 0 ? <Nothing title={t("jn.noNotices")}>{t("jn.noNoticesSub")}</Nothing> : read.value.map((n) => <One key={n.id} notice={n} open={(n.leaveUntil ?? n.from ?? "") >= today} />)}
      <p><Go href={hrefOf("membership")} onGo={() => go("membership")}>{t("nav.membership")}</Go></p>
    </You>
  );
}
function One({ notice: n, open }: { notice: Notice; open: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const write = () => {
    hand({ what: "message", subject: t("jn.leaveSubject", { title: n.title }), noticeId: n.id });
    go("messages");
  };
  return (
    <article className="col" style={{ gap: 16 }}>
      <div className="col" style={{ gap: 6 }}>
        <h2 className="h1 jn-mid" dir="auto">{n.title}</h2>
        <p className="mu">{n.from === null ? "" : t(open ? "jn.changesOn" : "jn.changedOn", { day: f.dayYear(n.from) })}{n.sentAt === null ? "" : ` ${t("jn.toldOn", { day: f.date(n.sentAt) })}`}</p>
      </div>
      <p className="p jn-lead" dir="auto">{n.body}</p>
      {n.worse && open && n.leaveUntil !== null ? (
        <Note icon="info" title={t("jn.dontWant")} action={<Btn onClick={write}>{t("nav.writeToTeam")}</Btn>}>{t("jn.leaveUntil", { day: f.day(n.leaveUntil) })}</Note>
      ) : null}
      {open ? <p className="mu">{t("jn.fineWithIt")}</p> : null}
    </article>
  );
}
