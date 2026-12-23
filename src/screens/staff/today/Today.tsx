/**
 * What waits for somebody of the team, and nothing else: to decide, money to settle, somebody new to greet, questions without an
 * answer, people at the door. No figure here says who is better than whom. Each part is read by itself, and fails by itself.
 */
import { Suspense, useState, type ReactNode } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { Caught } from "../../../app/Caught.tsx";
import { piece } from "../../../lib/pieces.tsx";
import { teamHref } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import { Loading, Offline } from "../../../components/States.tsx";
import { Btn, Go, Icon } from "../../../components/ui.tsx";
import type { Card } from "../../../data/run/start.ts";
import { allFailed, nothingWaits, readOwners, readToday, type Asking, type Decide, type Out, type Part, type Settle, type TodayNow, type Waiting, type Week } from "../../../data/run/today.ts";
import { firstName } from "../../../data/run/who.ts";
import { weekdayText } from "../../../i18n/format.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Face } from "../../../staff/Face.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { CardSheet } from "../settings/parts/CardSheet.tsx";
import { TeamPicture } from "../settings/parts/shared.tsx";
import { SampleBand } from "../start/parts/SampleBand.tsx";
import { AnswerForm, OutSheet, PostSheet, WithdrawalSheet, WithdrewSheet } from "./parts/sheets.tsx";

const StartList = piece(async () => ({ default: (await import("../start/Start.tsx")).StartList }));
/** From this many on, the oldest come first and the rest is counted by space. */
const BUSY = 13;
const TEN = 10;

export default function Today({ port }: TeamScreenProps) {
  const { locale } = useI18n();
  const f = useFormat();
  const version = useTeam((s) => s.version);
  // A save here moves what waits, not how far the start list is: that is asked once for each visit, and when the sample goes.
  // While nobody ever knocked, the start list is the page: then it is what a save moves.
  const [round, setRound] = useState(0);
  const [nobody, setNobody] = useState(false);
  const first = useAsync(async () => { const read = await readOwners(port).catch(() => null); setNobody(read?.nobody === true); return read; }, [round, nobody ? version : 0]);
  const held = useAsync(() => readToday(port), [version]);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const noon = new Date(`${today}T12:00:00Z`);
  // English as everywhere here: the day before the month, whatever kind of English.
  const title = locale.startsWith("en") ? `${weekdayText(locale, today, "long")}, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(noon)}` : new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(noon);
  if (held.status !== "ready" || first.status !== "ready") return <Page title={title}>{held.status === "error" ? <Offline onRetry={held.reload} /> : <Loading />}</Page>;
  const [now, owners] = [held.value, first.value];
  if (allFailed(now)) return <Page title={title}><Offline onRetry={held.reload} /></Page>;
  // The first evening: nobody ever knocked, and nothing waits. The start list is what there is to do today.
  if (owners?.nobody === true && nothingWaits(now)) return <Caught at="start" page={(said) => <Page title={title}>{said}</Page>}><Suspense fallback={<Page title={title}><Loading /></Page>}><StartList port={port} now={owners.start} sample={owners.sample} /></Suspense></Caught>;
  return (
    <>
      <Police now={now} today={today} />
      {owners?.sample.loaded === true ? <SampleBand port={port} trial={owners.sample.trial === true} onGone={() => setRound(round + 1)} /> : null}
      <Page title={title}>
        <Board port={port} now={now} card={now.card} again={held.reload} left={owners?.left ?? 0} />
      </Page>
    </>
  );
}

function Board({ port, now, card, again, left }: { port: TeamPort; now: TodayNow; card: Card | null; again: () => void; left: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const waiting = now.waiting.ok ? now.waiting.value.list : [];
  const waits = now.waiting.ok ? now.waiting.value.n : 0;
  // Nobody is greeted who has no name here any more: they deleted their account.
  const hello = waits < BUSY ? (waiting.find((w) => w.first && w.by !== null) ?? null) : null;
  const others = waiting.filter((w) => w !== hello);
  const fail = <Fail onRetry={again} />;
  const quiet = nothingWaits(now);
  const next = now.week.ok ? now.week.value.next : null;
  return (
    <div className="rn-main" style={{ marginTop: 12 }}>
      <div className="rn-stack">
        {quiet ? (
          <section className="col" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 40 }}>{t("rn.nothingWaits")}</h2>
            {next === null ? <p style={{ fontSize: 20 }}>{t("rn.nothingPlanned")} <Go href={teamHref("events")} onGo={() => goTeam("events")}>{t("rn.pickDate")}</Go></p> : <p style={{ fontSize: 20 }}><Next next={next} /></p>}
          </section>
        ) : null}
        <OnPart part={now.decide} title={t("rn.decide")} fail={fail}>{(d) => <DecideBlock d={d} />}</OnPart>
        <OnPart part={now.settle} title={t("rn.settle")} fail={fail}>{(s) => <SettleBlock port={port} s={s} late={now.late} />}</OnPart>
        {hello !== null ? <Hello port={port} post={hello} card={card} onOpen={() => setOpen(hello.id)} /> : null}
        <OnPart part={now.waiting} title={t("rn.waiting")} fail={fail}>{() => (others.length === 0 ? null : waits >= BUSY ? <Busy n={waits} list={others} onOpen={setOpen} port={port} /> : <Block title={t("rn.waiting")} n={others.length}><ul>{others.map((w) => <WaitingRow key={w.id} port={port} post={w} onOpen={() => setOpen(w.id)} />)}</ul></Block>)}</OnPart>
      </div>
      <aside className="rn-aside">
        <OnPart part={now.asking} title={t("rn.wantToJoin")} fail={fail}>{({ n, list }) => (n === 0 ? null : <AskingBlock port={port} n={n} list={list} />)}</OnPart>
        <OnPart part={now.messages} title={t("team.messages")} fail={fail}>
          {(n) => (n === 0 ? null : <Block title={t("team.messages")} n={n}><div className="rn-line row between" style={{ paddingBottom: 0 }}><p className="mu">{t(n === 1 ? "rn.oneMessage" : "rn.someMessages")}</p><Go className="btn" href={teamHref("messages")} onGo={() => goTeam("messages")}>{t("rn.readThem")}</Go></div></Block>)}
        </OnPart>
        <OnPart part={now.quiet} title={t("rn.goneQuiet")} fail={fail}>
          {(q) => (q.n === 0 ? null : <Block title={t("rn.goneQuiet")} n={q.n}><div className="rn-line row between" style={{ paddingBottom: 0 }}><p className="mu">{t("rn.noVisit", { days: q.days })}</p><Go className="btn" href={teamHref("members")} onGo={() => goTeam("members")}>{t("rn.seeWho")}</Go></div></Block>)}
        </OnPart>
        <OnPart part={now.week} title={t("rn.thisWeek")} fail={fail}>{(w) => <WeekBlock w={w} withNext={!quiet} />}</OnPart>
        {left > 0 ? <p className="rn-line" style={{ paddingBottom: 0 }}><Go href={teamHref("start")} onGo={() => goTeam("start")}>{t(left === 1 ? "rn.startLeftOne" : "rn.startLeft", { n: left })}</Go></p> : null}
        {card !== null && !port.me().can("settings", "update") ? (
          <Block title={t("rn.myCard")}>
            <div className="rn-line row" style={{ paddingBottom: 0 }}>
              <Face port={port} name={card.name} cardId={card.id} size={40} />
              <div className="grow"><b className="b"><bdi>{card.name}</bdi></b><p className="s mu">{t("rn.myCardSub")}</p></div>
              <Btn onClick={() => setCardOpen(true)}>{t("rn.change")}</Btn>
            </div>
          </Block>
        ) : null}
      </aside>
      {open === null ? null : <PostSheet port={port} id={open} card={card} onClose={() => setOpen(null)} />}
      {cardOpen ? <CardSheet port={port} card={card} title={t("rn.myCard")} onClose={() => setCardOpen(false)} /> : null}
    </div>
  );
}

function Block({ title, n, first = false, children }: { title: string; n?: number; first?: boolean; children: ReactNode }) {
  return <section className={first ? "rn-block rn-first" : "rn-block"}><h2>{title}{n === undefined ? null : <span className="num">, {n}</span>}</h2>{children}</section>;
}
function OnPart<T>({ part, title, fail, children }: { part: Part<T>; title: string; fail: ReactNode; children: (value: T) => ReactNode }) {
  return part.ok ? <>{children(part.value)}</> : <Block title={title}>{fail}</Block>;
}
function Fail({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return <div role="alert" className="rn-line row wrap between"><p>{t("rn.partFailed")}</p><Btn icon="refresh-cw" onClick={onRetry}>{t("common.tryAgain")}</Btn></div>;
}
function Line({ title, sub, act }: { title: ReactNode; sub?: ReactNode; act: ReactNode }) {
  return <li className="rn-line tall row act" style={{ gap: 20 }}><div className="grow"><p className="rn-big">{title}</p>{sub === undefined ? null : <p className="mu">{sub}</p>}</div>{act}</li>;
}

const TARGET: Record<string, MessageKey> = { post: "rn.repPost", comment: "rn.repComment", card: "rn.repCard" };
const REASON: Record<string, MessageKey> = { illegal: "rn.why.illegal", intimate: "rn.why.intimate", copyright: "rn.why.copyright", about_me: "rn.why.about_me", rude: "rn.why.rude", spam: "rn.why.spam", off_topic: "rn.why.off_topic", other: "rn.why.other" };
/** An order by the police or a court stands over everything, with the time it leaves. */
function Police({ now, today }: { now: TodayNow; today: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const orders = now.decide.ok ? now.decide.value.reports.filter((r) => r.police) : [];
  if (orders.length === 0) return null;
  return (
    <div className="rn-police" role="alert">
      {orders.map((o) => (
        <div key={o.id} className="wide row wrap" style={{ gap: 16 }}>
          <Icon name="triangle-alert" size={24} />
          <p className="grow">{o.due === null ? t("rn.police") : t("rn.policeBy", { time: f.dayOf(o.due) === today ? f.time(o.due) : f.when(o.due) })}</p>
          <Btn onClick={() => goTeam("report", o.id)}>{t("rn.readIt")}</Btn>
        </div>
      ))}
    </div>
  );
}
function DecideBlock({ d }: { d: Decide }) {
  const { t } = useI18n();
  const f = useFormat();
  const reports = d.reports.filter((r) => !r.police);
  if (reports.length + d.objections.length === 0) return null;
  return (
    <Block title={t("rn.decide")}>
      <ul>
        {reports.map((r) => (
          <Line key={r.id} title={r.space === null ? t("rn.repSomething") : t(TARGET[r.target] ?? "rn.repPost", { space: r.space })} sub={<>{REASON[r.reason] === undefined ? null : `${t(REASON[r.reason]!)}. `}{r.due === null ? null : t("rn.decideBy", { day: f.day(r.due) })}</>}
            act={<Go className="btn" href={teamHref("report", r.id)} onGo={() => goTeam("report", r.id)}>{t("rn.look")}</Go>} />
        ))}
        {d.objections.map((o) => (
          <Line key={o.id} title={t(o.what === "banned" ? "rn.objBan" : o.what === "paused" ? "rn.objPause" : o.what === "warned" ? "rn.objWarn" : "rn.objOther", { name: o.name === null ? t("rn.noName") : firstName(o.name) })} sub={o.text === "" ? undefined : <span dir="auto" className="clamp" style={{ WebkitLineClamp: 3 }}>“{o.text}”</span>}
            act={<Go className="btn" href={teamHref("report", `o-${o.id}`)} onGo={() => goTeam("report", `o-${o.id}`)}>{t("rn.readIt")}</Go>} />
        ))}
      </ul>
    </Block>
  );
}

/** The sum for days that were paid and not used, as Adminium counts it. Asked for only where somebody may act on it. */
function Unused({ port, id }: { port: TeamPort; id: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const held = useAsync(() => port.money(id), [id]);
  const sum = held.status === "ready" ? (held.value?.unused ?? null) : null;
  return <>{sum === null ? t("rn.unusedOpen") : t("rn.unusedSum", { sum: f.money(sum) })}</>;
}
/** Who is not in and has a level all the same, and what Adminium does with their money if nobody does anything. */
const OUT: Record<Out["by"], MessageKey> = { banned: "rn.outBanned", refused: "rn.outRefused", waiting: "rn.outWaiting", young: "rn.outYoung", left: "rn.outLeft" };
function useOut() {
  const { t } = useI18n();
  const f = useFormat();
  return (o: Out): string =>
    o.renews ? (o.next === null || o.nextOn === null ? t("rn.outRenewsSoon", { sum: f.money(o.next ?? 0) }) : t("rn.outRenews", { sum: f.money(o.next), day: f.day(o.nextOn) })) : o.until === null ? t("rn.outEndsSoon") : t("rn.outEnds", { day: f.day(o.until) });
}
function SettleBlock({ port, s, late }: { port: TeamPort; s: Settle; late: number }) {
  const [out, setOut] = useState<Pick<Out, "membershipId" | "level" | "name" | "until" | "renews"> | null>(null);
  const [gone, setGone] = useState<Settle["withdrew"][number] | null>(null);
  const says = useOut();
  const { t } = useI18n();
  const f = useFormat();
  const [notice, setNotice] = useState<Settle["withdrawals"][number] | null>(null);
  const mine = port.me().can("settings", "update");
  if (Object.values(s).every((l) => l.length === 0)) return null;
  const name = (n: string | null) => n ?? t("rn.noName");
  const by = (o: NonNullable<typeof out>) => (mine ? <Btn onClick={() => setOut(o)}>{t("rn.settleIt")}</Btn> : <p className="mu b">{t("rn.ownerSettles")}</p>);
  const member = (id: string | null, label: MessageKey) => (!mine ? <p className="mu b">{t("rn.ownerSettles")}</p> : id === null ? <span /> : <Go className="btn" href={teamHref("member", id)} onGo={() => goTeam("member", id)}>{t(label)}</Go>);
  return (
    <Block title={t("rn.settle")}>
      <ul>
        {s.withdrawals.map((w) => <Line key={w.id} title={t("rn.withdrew", { name: w.name })} sub={t("rn.withdrewSub", { when: f.when(w.at) })} act={mine ? <Btn onClick={() => setNotice(w)}>{t("rn.look")}</Btn> : <p className="mu b">{t("rn.ownerSettles")}</p>} />)}
        {s.serious.map((x, i) => <Line key={`s${String(i)}`} title={t("rn.serious", { name: name(x.name) })} sub={t("rn.seriousSub", { day: f.day(x.at) })} act={member(x.personId, "rn.look")} />)}
        {s.withdrew.map((w) =>
          w.late ? <Line key={w.membershipId} title={t("rn.withdrewLate", { name: name(w.name), level: w.level })} sub={t("rn.withdrewLateSub", { day: f.day(w.at), until: f.day(w.until) })} act={by({ ...w, until: null, renews: !w.ends })} />
            : <Line key={w.membershipId} title={t("rn.outWithdrew", { name: name(w.name), level: w.level })} sub={t("rn.outWithdrewSub", { day: f.day(w.at) })} act={mine ? <Btn onClick={() => setGone(w)}>{t("rn.settleIt")}</Btn> : <p className="mu b">{t("rn.ownerSettles")}</p>} />)}
        {s.out.map((o) => <Line key={o.membershipId} title={t(OUT[o.by], { name: name(o.name), level: o.level })} sub={says(o)} act={o.decisionId !== null ? member(o.personId, "rn.settleIt") : by(o)} />)}
        {s.bans.map((b) => <Line key={b.decisionId} title={t(f.dayOf(b.at) === f.dayOf(new Date(port.now()).toISOString()) ? "rn.bannedToday" : "rn.banned", { name: name(b.name), day: f.day(b.at) })} sub={mine && b.membershipId !== null ? <Unused port={port} id={b.membershipId} /> : t("rn.unusedOpen")} act={member(b.personId, "rn.settleIt")} />)}
        {s.late.map((l) => <Line key={l.personId} title={t("rn.late", { name: name(l.name), level: l.level })} sub={t("rn.lateSub")} act={member(l.personId, "rn.look")} />)}
        {late > s.late.length ? <Line title={t(late - s.late.length === 1 ? "rn.moreLateOne" : "rn.moreLate", { n: late - s.late.length })} act={<Go className="btn" href={teamHref("members")} onGo={() => goTeam("members")}>{t("rn.seeWho")}</Go>} /> : null}
        {s.due.map((n) => <Line key={n.id} title={t("rn.isDue", { title: n.title })} sub={t("rn.isDueSub", { day: f.day(n.from) })} act={<Btn onClick={() => (n.levels[0] === undefined ? goTeam("levels") : goTeam("level", n.levels[0]))}>{t("rn.makeChange")}</Btn>} />)}
      </ul>
      {gone === null ? null : <WithdrewSheet port={port} of={gone} name={name(gone.name)} onClose={() => setGone(null)} />}
      {out === null ? null : <OutSheet port={port} out={out} name={name(out.name)} onClose={() => setOut(null)} />}
      {notice === null ? null : <WithdrawalSheet port={port} notice={notice} onClose={() => setNotice(null)} />}
    </Block>
  );
}

function Hello({ port, post, card, onOpen }: { port: TeamPort; post: Waiting; card: Card | null; onOpen: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const name = post.by === null ? t("rn.noName") : firstName(post.by);
  const same = f.dayOf(post.at) === f.dayOf(new Date(port.now()).toISOString());
  return (
    <section className={`yellow rn-hello rn-first${post.picture === null ? " bare" : ""}`}>
      {post.picture === null ? null : <TeamPicture port={port} id={post.picture} />}
      <div className="col" style={{ gap: 14 }}>
        <div className="col" style={{ gap: 6 }}>
          <h2>{t("rn.sayHello")}</h2>
          <p style={{ fontSize: 18 }}>{t("rn.firstPost", { name, when: same ? f.time(post.at) : f.when(post.at) })}</p>
        </div>
        {post.title === "" ? null : <p className="b" dir="auto">{post.title}</p>}
        {post.body === "" ? null : <p dir="auto" className="clamp" style={{ WebkitLineClamp: 5 }}>“{post.body}”</p>}
        {ANSWERS && card !== null ? <AnswerForm port={port} post={post} card={card} name={name} ink /> : null}
        <div className="row wrap"><Btn kind={ANSWERS ? "line" : "ink"} onClick={onOpen}>{t("rn.readWhole")}</Btn>{ANSWERS || post.personId === null ? null : <Btn kind="line" onClick={() => goTeam("member", post.personId)}>{t("rn.writeTo", { name })}</Btn>}</div>
      </div>
    </section>
  );
}
function WaitingRow({ port, post, onOpen }: { port: TeamPort; post: Waiting; onOpen: () => void }) {
  const f = useFormat();
  return (
    <li>
      <button type="button" className="rn-line row rn-row" onClick={onOpen}>
        <span className="rn-thumb">{post.picture === null ? <Icon name="message-square" size={22} /> : <TeamPicture port={port} id={post.picture} />}</span>
        <span className="grow"><span className="rn-name" dir="auto" style={{ display: "block" }}>{post.title === "" ? post.body.slice(0, 90) : post.title}</span><span className="s su">{post.space} · <bdi className="num">{f.when(post.at)}</bdi></span></span>
        <Icon name="arrow-right" />
      </button>
    </li>
  );
}
function Busy({ port, n, list, onOpen }: { port: TeamPort; n: number; list: readonly Waiting[]; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const [ten, setTen] = useState(false);
  const spaces = [...new Set(list.map((w) => w.spaceId))].map((id) => ({ id, name: list.find((w) => w.spaceId === id)!.space, n: list.filter((w) => w.spaceId === id).length })).sort((a, b) => b.n - a.n);
  return (
    <>
      <section className="yellow col" style={{ gap: 14, padding: "28px 32px" }}>
        <h2 style={{ fontSize: 38 }}>{t("rn.manyWait", { n })}</h2>
        <p style={{ fontSize: 18 }}>{t("rn.oldestFirst")}</p>
        {ten ? null : <Btn kind="ink" large className="start" onClick={() => setTen(true)}>{t("rn.showTen", { n: TEN })}</Btn>}
      </section>
      {ten ? <Block title={t("rn.theOldest", { n: TEN })}><ul>{list.slice(0, TEN).map((w) => <WaitingRow key={w.id} port={port} post={w} onOpen={() => onOpen(w.id)} />)}</ul></Block> : null}
      <ul>{spaces.map((s) => <li key={s.id} className="rn-line row between"><b className="b" style={{ fontSize: 19 }}>{s.name}</b><span className="mu num">{t("rn.nWaiting", { n: s.n })}</span></li>)}</ul>
    </>
  );
}
function AskingBlock({ port, n, list }: { port: TeamPort; n: number; list: readonly Asking[] }) {
  const { t } = useI18n();
  return (
    <Block title={t("rn.wantToJoin")} n={n}>
      <ul>
        {list.map((a) => (
          <li key={a.id} className="rn-line row" style={{ padding: "12px 0", alignItems: "flex-start" }}>
            <Face port={port} name={a.name} personId={a.personId} size={40} />
            <div className="grow"><b className="b"><bdi>{a.name ?? t("rn.noName")}</bdi></b>{a.answer === null ? null : <p className="mu clamp" dir="auto" style={{ WebkitLineClamp: 3 }}>“{a.answer}”</p>}</div>
          </li>
        ))}
      </ul>
      <Go className="btn start" href={teamHref("approve")} onGo={() => goTeam("approve")}>{t("rn.look")}</Go>
    </Block>
  );
}
function Next({ next }: { next: NonNullable<Week["next"]> }) {
  const { t } = useI18n();
  const f = useFormat();
  return <><Go href={teamHref("event", next.id)} onGo={() => goTeam("event", next.id)}><bdi>{next.title}</bdi></Go>, {f.when(next.at)}: {next.places === null ? t("rn.coming", { n: next.coming }) : t("rn.comingOf", { n: next.coming, of: next.places })}</>;
}
function WeekBlock({ w, withNext }: { w: Week; withNext: boolean }) {
  const { t } = useI18n();
  return (
    <Block title={t("rn.thisWeek")}>
      <p className="rn-week num">{t("rn.week", { joined: w.joined, left: w.left, posts: w.posts })}</p>
      {withNext && w.next !== null ? <p><Next next={w.next} /></p> : null}
    </Block>
  );
}
