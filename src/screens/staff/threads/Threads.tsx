/**
 * Messages with members. Those that wait for the team stand first; the one that is open stands beside the list, and on a phone
 * in its place. What somebody of the team writes carries the name on their card.
 */
import { useEffect, useRef, useState } from "react";

import { teamHref } from "../../../app/address.ts";
import { WEEKLY_MAIL } from "../../../app/features.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import { Nothing, Note } from "../../../components/States.tsx";
import { Back, Btn, Go, Tag, TextBox } from "../../../components/ui.tsx";
import { num, str, yes } from "../../../data/core/rows.ts";
import { askPage, eq } from "../../../data/people/ask.ts";
import { readMember, type OneMember } from "../../../data/people/member.ts";
import { BODY_MOST, markRead, NoCard, readInbox, readWhole, reply, setClosed, take, THREADS_PAGE, type ThreadLine, type ThreadWhole } from "../../../data/people/threads.ts";
import { firstName } from "../../../data/run/who.ts";
import { addDays, instantIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, goTeam, tell } from "../../../staff/state.ts";
import { FacePic, useMoment, useNamed } from "../member/shared.tsx";
import { EndNow } from "../member/sheets.tsx";
import { Read, useSave } from "../settings/parts/shared.tsx";
import { NewMessage } from "./NewMessage.tsx";

export default function Threads({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const [writing, setWriting] = useState(false);
  const [most, setMost] = useState(THREADS_PAGE);
  const write = port.me().can("threads", "create") ? <Btn icon="plus" onClick={() => setWriting(true)}>{t("pe.newMessage")}</Btn> : null;
  return (
    <Page title={t("team.messages")} {...(write === null ? {} : { actions: write })}>
      <div className={rest === null ? "pe-talks" : "pe-talks one"}>
        <div className="pe-inbox">
          <Read read={() => readInbox(port, most)} on={[most]}>
            {(box) => (
              <>
                {box.open.length + box.others.length === 0 ? <Nothing title={t("pe.noThreads")}>{t("pe.noThreadsSub")}</Nothing> : null}
                <ul className="pe-list">{[...box.open, ...box.others].map((m) => <Line key={m.id} port={port} line={m} on={m.id === rest} />)}</ul>
                {box.total > box.others.length ? <Btn className="start" onClick={() => setMost(most + THREADS_PAGE)}>{t("pe.more")}</Btn> : null}
              </>
            )}
          </Read>
        </div>
        <div className="col" style={{ gap: 28, minWidth: 0 }}>
          {rest === null ? <Weekly port={port} /> : (
            <>
              <span className="pe-only-small"><Back href={teamHref("messages")} onGo={() => goTeam("messages")}>{t("pe.allMessages")}</Back></span>
              <Read key={rest} read={() => readWhole(port, rest)} on={[rest]}>{(m) => (m === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : <Talk port={port} talk={m} />)}</Read>
            </>
          )}
        </div>
      </div>
      {writing ? <NewMessage port={port} to={null} onClose={(id) => { setWriting(false); if (id !== null) goTeam("message", id); }} /> : null}
    </Page>
  );
}
function Line({ port, line, on }: { port: TeamPort; line: ThreadLine; on: boolean }) {
  const { t } = useI18n();
  const when = useMoment(port);
  const named = useNamed();
  return (
    <li>
      <Go className="pe-pick" href={teamHref("message", line.id)} onGo={() => goTeam("message", line.id)} {...(on ? { "aria-current": "true" as const } : {})}>
        <FacePic port={port} name={line.person.name} picture={line.person.picture} size={40} />
        <span className="grow" style={{ minWidth: 0 }}><span className="pe-who">{named(line.person.name)}</span> <span className="s mu num">{when(line.at)}</span><span className="clamp1"><bdi>{line.last === "" ? line.subject : line.last}</bdi></span></span>
        <span className={line.state === "open" ? "new" : "s mu"}>{t(`pe.t.${line.state}`)}</span>
      </Go>
    </li>
  );
}

function Talk({ port, talk }: { port: TeamPort; talk: ThreadWhole }) {
  const { t } = useI18n();
  const when = useMoment(port);
  const full = useNamed()(talk.person.name);
  const name = talk.person.name === null ? full : firstName(full);
  const { run, busy, failed } = useSave();
  const [text, setText] = useState("");
  const [noCard, setNoCard] = useState(false);
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    void markRead(port, talk);
  }, [port, talk]);
  const me = port.me();
  const writes = me.can("thread_messages", "create") && talk.reachable;
  const send = () => {
    setNoCard(false);
    void run(async () => {
      try {
        await reply(port, talk, text);
        return true;
      } catch (error) {
        if (!(error instanceof NoCard)) throw error;
        setNoCard(true);
        return false;
      }
    }, (sent) => { if (sent) { setText(""); tell(t("pe.msgSentOne", { name })); } });
  };
  return (
    <section className="card pe-talk" aria-label={talk.subject}>
      <header className="row wrap" style={{ gap: 12 }}>
        <FacePic port={port} name={talk.person.name} picture={talk.person.picture} size={44} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h2 className="h3"><bdi>{talk.subject}</bdi></h2>
          <p className="row wrap" style={{ gap: 8 }}><Go href={teamHref("member", talk.person.id)} onGo={() => goTeam("member", talk.person.id)}>{talk.person.name === null ? t("pe.openMember") : full}</Go>{talk.state === "closed" ? <Tag>{t("pe.t.closed")}</Tag> : null}</p>
        </div>
      </header>
      <p className="row wrap s mu" style={{ gap: 8 }}>
        {talk.taken === null ? t("pe.nobodyTook") : talk.taken.id === me.id ? t("pe.youTook") : t("pe.somebodyTook", { name: talk.taken.name ?? t("pe.aColleague") })}
        {talk.state === "closed" ? null : <Btn kind="quiet" busy={busy} onClick={() => void run(() => take(port, talk.id, talk.taken?.id !== me.id))}>{t(talk.taken?.id === me.id ? "pe.letGo" : talk.taken === null ? "pe.take" : "pe.takeOver")}</Btn>}
      </p>
      <ol className="pe-said" aria-label={t("team.messages")}>
        {talk.messages.map((m) => (
          <li key={m.id} className={m.team ? "team" : ""}>
            <p className="s mu"><b className="b">{m.team ? (m.by ?? t("pe.theTeam")) : name}</b> · <span className="num">{when(m.at)}</span>{m.team && m.read ? ` · ${t("pe.wasRead")}` : ""}</p>
            <p className="pe-words" dir="auto">{m.body}</p>
          </li>
        ))}
      </ol>
      {talk.notice === null ? null : <Leaves port={port} talk={talk} name={name} />}
      {writes ? (
        <>
          <TextBox className="pe-mid" label={t("pe.yourAnswer")} rows={3} value={text} maxLength={BODY_MOST} onChange={(e) => setText(e.target.value)} {...(talk.state === "closed" ? { hint: t("pe.answerOpens") } : {})} />
          {failed}
          {noCard ? <Note tone="warn" icon="user-round" alert>{t("pe.needCard")}</Note> : null}
          <div className="row wrap">
            <Btn kind="primary" icon="send" busy={busy} disabled={text.trim() === ""} onClick={send}>{t("pe.send")}</Btn>
            <Btn kind="quiet" busy={busy} onClick={() => void run(() => setClosed(port, talk.id, talk.state !== "closed"), () => tell(t(talk.state === "closed" ? "pe.openedAgain" : "pe.closedNow")))}>{t(talk.state === "closed" ? "pe.openAgain" : "pe.closeIt")}</Btn>
          </div>
        </>
      ) : <Note>{t(talk.reachable ? "pe.onlyRead" : "pe.goneNoAnswer")}</Note>}
    </section>
  );
}
/** Somebody who answers a notice of a change may leave because of it, and the days not used go back. */
function Leaves({ port, talk, name }: { port: TeamPort; talk: ThreadWhole; name: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const [ending, setEnding] = useState(false);
  const day = talk.notice?.sentAt == null ? null : f.day(talk.notice.sentAt);
  return (
    <Read read={() => readMember(port, talk.person.id)}>
      {(one: OneMember | null) => {
        const money = one === null || one.money === "unknown" ? null : one.money;
        const mayEnd = money !== null && money.actions.includes("cancel-now");
        const over = one?.membership == null || ["ended", "lapsed"].includes(one.membership.status);
        return (
          <section className="yellow col" style={{ gap: 6 }}>
            <p className="b">{day === null ? t("pe.leavesNotice", { name }) : t("pe.leavesNoticeOf", { name, day })}</p>
            <p>{t(over ? "pe.leavesOver" : "pe.leavesSub", { level: one?.membership?.level ?? "", name })}</p>
            {over ? null : mayEnd ? <Btn kind="ink" className="start" onClick={() => setEnding(true)}>{t("pe.endWithRefund")}</Btn> : <p className="b">{t("pe.ownerSettles")}</p>}
            {ending && one !== null && money !== null ? <EndNow port={port} one={one} name={name} money={money} onClose={() => { setEnding(false); changed(); }} /> : null}
          </section>
        );
      }}
    </Read>
  );
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** When the weekly mail goes out next, or null while it is off. */
export function nextWeekly(now: number, zone: string, today: string, day: string, at: string): string {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const first = addDays(today, (DAYS.indexOf(day) - weekday + 7) % 7);
  const next = instantIn(first, at, zone);
  return Date.parse(next) > now ? next : instantIn(addDays(first, 7), at, zone);
}
function Weekly({ port }: { port: TeamPort }) {
  const { t } = useI18n();
  const f = useFormat();
  if (!WEEKLY_MAIL) return <section className="col pe-weekly"><h2 className="h2">{t("pe.weekly")}</h2><p className="mu">{t("rn.weeklyLater")}</p></section>;
  return (
    <section className="col pe-weekly">
      <h2 className="h2">{t("pe.weekly")}</h2>
      <Read read={async () => ({ settings: (await port.rows("settings", { most: 1 }))[0] ?? {}, yes: (await askPage(port, "people", { where: [eq("weekly_ok", true)], limit: 1 })).total })}>
        {({ settings, yes: said }) => {
          const address = str(settings["postal_address"]) !== null;
          const on = yes(settings["weekly_on"]);
          const said_ = t(said === 1 ? "pe.weeklyOne" : "pe.weeklyMany", { n: num(said) ?? 0 });
          const title = !address ? t("pe.weeklyMissing") : on ? t("pe.weeklyNext", { when: f.when(nextWeekly(port.now(), f.zone, f.dayOf(new Date(port.now()).toISOString()), str(settings["weekly_day"]) ?? "sun", str(settings["weekly_at"]) ?? "18:00")) }) : t("pe.weeklyOff");
          return <section className="yellow col" style={{ gap: 8 }}><h3 className="h3">{title}</h3><p>{address ? said_ : `${t("pe.weeklyAddress")} ${said_}`}</p><Go className="btn btn-i start" href={teamHref("settings", "mail")} onGo={() => goTeam("settings", "mail")}>{t("pe.weeklySettings")}</Go></section>;
        }}
      </Read>
      <p className="s mu">{t("pe.weeklyOwn")}</p>
    </section>
  );
}
