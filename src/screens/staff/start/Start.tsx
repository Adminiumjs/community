/**
 * From nothing to a community somebody can join: six things, in an order that works. It begins with what Adminium has to have
 * switched on, since without that nothing else here reaches anybody, and no link is shown before. The page keeps no list of its
 * own: what is there is done, wherever it was made.
 */
import { useState, type ReactNode } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Avatar, Btn, Go, Icon, Radio } from "../../../components/ui.tsx";
import { str } from "../../../data/core/rows.ts";
import { inviteAddress, makeInvitation, published, reachable, readStart, saveQuestion, STEPS, tonightLeft, type StartNow } from "../../../data/run/start.ts";
import { firstName } from "../../../data/run/who.ts";
import { timeIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Face } from "../../../staff/Face.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { changed, goTeam, tell, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { Ask, TeamPicture, usePeople, useSave } from "../settings/parts/shared.tsx";
import { QuestionSheet, WelcomeSheet, WhoSheet } from "./parts/sheets.tsx";

const QUESTIONS = ["rn.ask1", "rn.ask2", "rn.ask3"] as const;
export const useWords = () => {
  const { t } = useI18n();
  return { newsName: t("first.news"), talkName: t("first.talk") };
};
/** Good evening, by the community's clock. */
function useGreeting(port: TeamPort) {
  const { t } = useI18n();
  return (name: string) => {
    const hour = Number(timeIn(new Date(port.now()).toISOString(), port.zone()).slice(0, 2));
    const part = hour < 5 || hour >= 18 ? "Evening" : hour < 12 ? "Morning" : "Day";
    return name === "" ? t(`rn.good${part}`) : t(`rn.good${part}Name`, { name });
  };
}

export default function Start({ port }: TeamScreenProps) {
  const { t } = useI18n();
  const greet = useGreeting(port);
  const people = usePeople();
  const version = useTeam((s) => s.version);
  const held = useAsync(() => Promise.all([readStart(port), port.sample()]), [version]);
  const me = firstName(port.me().name);
  if (held.status !== "ready")
    return (
      <Page title={<span className="rn-start-title">{greet(me)}</span>}>
        {held.status === "error" ? <Offline onRetry={held.reload} /> : <><span className="vh"><Loading /></span><Bones /></>}
      </Page>
    );
  const [now, sample] = held.value;
  const left = tonightLeft(now);
  const name = firstName(now.card?.name ?? "") || me;
  const [title, sub] = left === 0 ? [now.members === 1 ? t("rn.oneIn") : now.members === 0 ? t("rn.whatStands") : t("rn.manyIn", { people: people(now.members) }), undefined] : left === 1 ? [t("rn.oneMore"), now.done.invite ? undefined : t("rn.oneMoreSub")] : [greet(name), t("rn.sixThings")];
  return (
    <>
      {sample.loaded ? <SampleBand port={port} /> : null}
      <Page title={<span className="rn-start-title">{title}</span>} sub={sub === undefined ? undefined : <span className="rn-lead" style={{ display: "block" }}>{sub}</span>}>
        <div className="rn-main">
          <div className="rn-stack" style={{ gap: 56 }}>
            <Steps port={port} now={now} />
            {now.people.length > 0 ? <Ten port={port} now={now} /> : null}
            <BeforeSelling port={port} now={now} />
          </div>
          <aside className="rn-aside">
            <Places now={now} />
            {sample.loaded ? null : <LoadSample port={port} />}
          </aside>
        </div>
      </Page>
    </>
  );
}
const Bones = () => (
  <div aria-hidden="true" style={{ maxWidth: 820 }}>
    {STEPS.map((n) => <div key={n} className="rn-line row" style={{ padding: "30px 0", alignItems: "flex-start", gap: 24 }}><span className="rn-skel" style={{ width: 56, height: 64 }} /><span className="grow col"><span className="rn-skel" style={{ width: "46%", height: 28 }} /><span className="rn-skel" style={{ width: "72%", height: 18 }} /></span></div>)}
  </div>
);

function Steps({ port, now }: { port: TeamPort; now: StartNow }) {
  const { t } = useI18n();
  const words = useWords();
  const save = useSave();
  const [sheet, setSheet] = useState<"who" | "welcome" | "question" | null>(null);
  const [ask, setAsk] = useState<(typeof QUESTIONS)[number]>(QUESTIONS[0]);
  const { done } = now;
  const next = STEPS.findIndex((k) => !done[k]) + 1;
  const kind = (n: number) => (n === next ? ({ kind: "ink", large: true } as const) : {});
  const space = (id: string) => now.spaces.find((s) => s.id === id)?.name ?? "";
  return (
    <section className="col" style={{ gap: 20 }}>
      {next === 0 ? <h2 className="h2">{t("rn.whatStands")}</h2> : <h2 className="h2">{t("rn.toBegin")}</h2>}
      <ol>
        <ReachStep now={now} on={next === 1} />
        {done.who ? <Done thumb={<Thumb port={port} picture={now.card?.picture ?? null} name={now.card?.name ?? ""} />} label={t("rn.whoYouAre")} onChange={() => setSheet("who")}><p className="rn-name">{str(now.settings["name"])}</p><p dir="auto">{now.card?.name}{now.card?.about ? `. ${now.card.about}` : null}</p></Done>
          : <Step n={2} now={next === 2} title={t("rn.showWho")} text={t("rn.showWhoSub")} action={<Btn {...kind(2)} onClick={() => setSheet("who")}>{t("rn.doIt")}</Btn>} />}
        {done.welcome ? <Done thumb={<Thumb port={port} picture={now.welcome!.picture} icon="megaphone" />} label={t("rn.yourWelcome", { space: space(now.welcome!.spaceId) })} onChange={() => setSheet("welcome")}>{now.welcome!.title === "" ? null : <p className="rn-name" dir="auto">{now.welcome!.title}</p>}<p className="clamp" style={{ WebkitLineClamp: 2 }} dir="auto">{now.welcome!.body}</p></Done>
          : <Step n={3} now={next === 3} title={t("rn.writeWelcome")} text={t("rn.writeWelcomeSub")} action={<Btn {...kind(3)} onClick={() => setSheet("welcome")}>{t("rn.writeIt")}</Btn>} />}
        {done.question ? <Done thumb={<Thumb port={port} picture={now.question!.picture} icon="message-square" />} label={t("rn.yourQuestion", { space: space(now.question!.spaceId) })} onChange={() => setSheet("question")}><p className="rn-name" dir="auto">{now.question!.title}</p><p className="clamp" style={{ WebkitLineClamp: 2 }} dir="auto">{now.question!.body}</p></Done>
          : (
            <Step n={4} now={next === 4} title={t("rn.askOne")} text={t("rn.askOneSub")} action={<Btn {...kind(4)} busy={save.busy} onClick={() => void save.run(() => saveQuestion(port, now, { title: t(ask), body: "" }, words), () => tell(t("rn.asked")))}>{t("rn.useThis")}</Btn>}>
              <fieldset className="rn-set" style={{ paddingTop: 8 }}>
                <legend className="vh">{t("rn.pickQuestion")}</legend>
                {QUESTIONS.map((q) => <Radio key={q} name="first-question" checked={ask === q} onChange={() => setAsk(q)} label={t(q)} />)}
                <Btn kind={next === 4 ? "line" : "plain"} onClick={() => setSheet("question")}>{t("rn.writeOwn")}</Btn>
              </fieldset>
              {save.failed}
            </Step>
          )}
        <LawStep now={now} on={next === 5} />
        <Invite port={port} now={now} on={next === 6} />
      </ol>
      {sheet === "who" ? <WhoSheet port={port} now={now} onClose={() => setSheet(null)} /> : null}
      {sheet === "welcome" ? <WelcomeSheet port={port} now={now} onClose={() => setSheet(null)} /> : null}
      {sheet === "question" ? <QuestionSheet port={port} now={now} onClose={() => setSheet(null)} /> : null}
    </section>
  );
}
function Step({ n, now, title, text, action, children }: { n: number; now: boolean; title: string; text: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className={now ? "rn-step yellow" : "rn-step"} aria-current={now ? "step" : undefined}>
      <span className="rn-no num" aria-hidden="true">{n}</span>
      <div className="grow col" style={{ gap: 8 }}>
        <h3>{title}</h3>
        <p style={{ fontSize: 18 }} className={now ? undefined : "mu"}>{text}</p>
        {children}
      </div>
      {action}
    </li>
  );
}
function Done({ thumb, label, onChange, children }: { thumb: ReactNode; label: string; onChange: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <li className="rn-line tall row" style={{ gap: 22 }}>
      {thumb}
      <div className="grow">
        <p className="row s pos b" style={{ gap: 6 }}><Icon name="check" size={18} />{label}</p>
        {children}
      </div>
      <Btn kind="quiet" aria-label={t("rn.changeNamed", { name: label })} onClick={onChange}>{t("rn.change")}</Btn>
    </li>
  );
}
const Thumb = ({ port, picture, name, icon = "image" }: { port: TeamPort; picture: string | null; name?: string; icon?: "image" | "megaphone" | "message-square" }) => (
  <span className="rn-pic square not-phone">{picture !== null ? <TeamPicture port={port} id={picture} /> : name !== undefined ? <Avatar name={name} size={72} /> : <Icon name={icon} size={28} />}</span>
);

/** Whether anybody outside gets here at all. The app only looks: each of the three is switched on in Adminium. */
function ReachStep({ now, on }: { now: StartNow; on: boolean }) {
  const { t } = useI18n();
  const { reach } = now;
  const button = on ? "btn btn-i" : "btn";
  if (reachable(reach))
    return (
      <li className="rn-line tall row" style={{ gap: 22 }}>
        <span className="rn-pic square not-phone"><Icon name="door-open" size={28} /></span>
        <div className="grow"><p className="row s pos b" style={{ gap: 6 }}><Icon name="check" size={18} />{t("rn.reachYes")}</p><p dir="auto" style={{ overflowWrap: "anywhere" }}>{t("rn.reachAddress", { address: reach.address })}</p></div>
      </li>
    );
  const lines: { ok: boolean; yes: string; no: string; way: { href: string; label: string } }[] = reach === null ? [] : [
    { ok: reach.open, yes: t("rn.reachOpen"), no: t("rn.reachShut"), way: { href: "/studio/public-api", label: t("rn.toPublicApi") } },
    { ok: reach.address !== null, yes: t("rn.reachAddress", { address: reach.address ?? "" }), no: t("rn.reachNoAddress"), way: { href: "/studio/settings", label: t("rn.toServer") } },
    { ok: reach.mails, yes: t("rn.reachMail"), no: t("rn.reachNoMail"), way: { href: "/studio/settings", label: t("rn.toServer") } },
  ];
  const first = lines.findIndex((l) => !l.ok);
  return (
    <Step n={1} now={on} title={t("rn.reachTitle")} text={reach === null ? t("rn.reachUnknown") : t("rn.reachSub")}>
      <ul className="col" style={{ gap: 14 }}>
        {lines.map((l, i) => (
          <li key={l.yes} className="row" style={{ gap: 10, alignItems: "flex-start" }}>
            <Icon name={l.ok ? "check" : "circle-alert"} size={20} style={{ marginTop: 3 }} />
            <div className="grow col" style={{ gap: 8 }}>
              <p className={l.ok ? undefined : "b"} style={{ overflowWrap: "anywhere" }}>{l.ok ? l.yes : l.no}</p>
              {/* Two that lie on the same page of Adminium need one way there. */}
              {l.ok || lines.slice(0, i).some((x) => !x.ok && x.way.href === l.way.href) ? null : <a className={i === first ? `${button} start` : "btn start"} href={l.way.href} target="_top">{l.way.label}</a>}
            </div>
          </li>
        ))}
      </ul>
      <Btn kind={on ? "line" : "plain"} className="start" icon="refresh-cw" onClick={() => changed()}>{t("rn.lookAgain")}</Btn>
    </Step>
  );
}
/** Who runs this and what is kept of people: asked of every community, also one that sells nothing. */
function LawStep({ now, on }: { now: StartNow; on: boolean }) {
  const { t } = useI18n();
  const go = () => goTeam("settings", "law");
  if (now.done.law)
    return (
      <li className="rn-line tall row" style={{ gap: 22 }}>
        <span className="rn-pic square not-phone"><Icon name="scale" size={28} /></span>
        <p className="grow row s pos b" style={{ gap: 6 }}><Icon name="check" size={18} />{t("rn.lawDone")}</p>
        <Go className="btn btn-q" href={teamHref("settings", "law")} onGo={go} aria-label={t("rn.changeNamed", { name: t("rn.part.law") })}>{t("rn.change")}</Go>
      </li>
    );
  return <Step n={5} now={on} title={t("rn.lawTitle")} text={t("rn.lawSub")} action={<Go className={on ? "btn btn-i btn-l" : "btn"} href={teamHref("settings", "law")} onGo={go}>{t("rn.lawDo")}</Go>} />;
}

/** The link for the first ones. It is made with the first press, and a link that was switched off is said to be off. */
function Invite({ port, now, on }: { port: TeamPort; now: StartNow; on: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  const { invitation } = now;
  const works = invitation?.works === true;
  const reach = reachable(now.reach) ? now.reach : null;
  const link = (code: string) => (reach === null ? null : inviteAddress(code, teamHref("today"), window.location.origin, reach));
  const address = works ? link(invitation.code) : null;
  const make = () => void save.run(() => makeInvitation(port, { label: t("rn.firstOnes"), levelId: null, most: "", endsOn: "" }), (row) => { const made = link(String(row["code"])); if (made !== null) copy(made); });
  const copy = (link: string) => void navigator.clipboard.writeText(link).then(() => tell(t("rn.copied")), () => tell(t("rn.copyByHand")));
  const button = { ...(on ? ({ kind: "ink", large: true } as const) : {}) };
  return (
    <Step n={6} now={on} title={t("rn.inviteTen")} text={t(now.welcome !== null && now.question !== null ? "rn.inviteTenSub" : "rn.inviteTenEarly")} action={address !== null || reach === null ? undefined : <Btn {...button} busy={save.busy} onClick={make}>{t(invitation === null ? "rn.makeLink" : "rn.newLink")}</Btn>}>
      {reach === null ? <p className="b">{t("rn.noLinkYet")}</p> : now.done.law ? null : <Note tone="warn" icon="scale">{t("rn.lawBefore")}</Note>}
      {invitation !== null && !works ? <p className="b" role="status">{t(invitation.over ? "rn.linkOff" : invitation.most !== null && invitation.used >= invitation.most ? "rn.linkFull" : "rn.linkOver", { day: invitation.endsOn === null ? "" : f.day(invitation.endsOn) })}</p> : null}
      {address === null ? null : (
        <>
          <div className="row wrap" style={{ gap: 10 }}>
            <input className="in grow rn-code" style={{ minWidth: 220 }} readOnly dir="ltr" value={address} aria-label={t("rn.yourLink")} onFocus={(e) => e.target.select()} />
            <Btn {...button} icon="copy" onClick={() => copy(address)}>{t("rn.copyLink")}</Btn>
          </div>
          <p>{invitation!.used === 0 ? t("rn.notUsed") : t(invitation!.used === 1 ? "rn.usedOnce" : "rn.used", { n: invitation!.used })}</p>
          {now.settings["joining"] === "approval" ? <p className="s">{t("rn.linkSkips")}</p> : null}
        </>
      )}
      {save.failed}
    </Step>
  );
}

/** Who came, and who wrote already. In the order they came in the alphabet: nobody is first here. */
function Ten({ port, now }: { port: TeamPort; now: StartNow }) {
  const { t } = useI18n();
  const list = [...now.people].sort((a, b) => Number(b.wrote !== null) - Number(a.wrote !== null));
  return (
    <section className="col">
      <h2 className="h2">{t("rn.whoIsIn")}</h2>
      <ul className="rn-ten">
        {list.map((p) => (
          <li key={p.id} className="rn-line row" style={{ padding: "12px 0", minHeight: 68 }}>
            <Face port={port} name={p.name} personId={p.id} />
            <p><b className="b">{p.name === null ? t("rn.noName") : firstName(p.name)}</b> <span className={p.wrote === null ? "mu" : undefined}>{t(p.wrote === null ? "rn.notWritten" : p.wrote === "answer" ? "rn.answeredSome" : "rn.startedSome")}</span></p>
          </li>
        ))}
      </ul>
      {now.members > 10 ? <Go href={teamHref("members")} onGo={() => goTeam("members")} className="start">{t("rn.allMembers")}</Go> : null}
      {ANSWERS ? <p className="mu">{t("rn.firstAnswer")} <Go href={teamHref("today")} onGo={() => goTeam("today")}>{t("rn.toToday")}</Go></p> : null}
    </section>
  );
}

function BeforeSelling({ port, now }: { port: TeamPort; now: StartNow }) {
  const { t } = useI18n();
  const pay = port.payments();
  const items: { done: boolean; title: string; sub: string; href: string; go?: () => void }[] = [
    { done: now.levels > 0, title: t("rn.sLevels"), sub: t(now.levels > 0 ? "rn.sLevelsDone" : "rn.sLevelsSub"), href: teamHref(now.levels > 0 ? "levels" : "level", now.levels > 0 ? null : "new"), go: () => (now.levels > 0 ? goTeam("levels") : goTeam("level", "new")) },
    { done: pay.on && pay.online, title: t("rn.sPay"), sub: t("rn.sPaySub"), href: "/studio/payments" },
    { done: published(now.ready, ["terms", "withdrawal_info"]), title: t("rn.sLegal"), sub: t("rn.sLegalSub"), href: teamHref("settings", "law"), go: () => goTeam("settings", "law") },
    { done: now.event, title: t("rn.sEvent"), sub: t("rn.sEventSub"), href: teamHref("events"), go: () => goTeam("events") },
  ];
  return (
    <section className="col" style={{ gap: 18 }}>
      <h2 className="h2">{t("rn.beforeSell")}</h2>
      <ol className="rn-sell">
        {items.map((i, at) => {
          const inside = (
            <>
              {i.done ? <span className="rn-no small pos"><Icon name="check" size={24} /></span> : <span className="rn-no small num" aria-hidden="true">{at + STEPS.length + 1}</span>}
              <span className="grow"><span className="rn-name" style={{ display: "block" }}>{i.title}{i.done ? <span className="vh"> ({t("rn.isDone")})</span> : null}</span><span className="mu">{i.sub}</span></span>
              <Icon name="arrow-right" style={{ marginTop: 3 }} />
            </>
          );
          return <li key={i.title} className="rn-line" style={{ padding: 0 }}>{i.go === undefined ? <a className="plain" href={i.href} target="_top">{inside}</a> : <Go className="plain" href={i.href} onGo={i.go}>{inside}</Go>}</li>;
        })}
      </ol>
    </section>
  );
}
function Places({ now }: { now: StartNow }) {
  const { t } = useI18n();
  const open = now.spaces.filter((s) => s.open);
  return (
    <section className="col">
      <h2 className="h3">{t("rn.yourPlaces")}</h2>
      <ul>{now.spaces.map((s) => <li key={s.id} className="rn-line" style={{ padding: "12px 0" }}><Go href={teamHref("space", s.id)} onGo={() => goTeam("space", s.id)} className="b plain" style={{ fontSize: 18 }}>{s.name}</Go><p className="s mu">{s.about}{s.open ? null : ` ${t("rn.notOpenYet")}`}</p></li>)}</ul>
      {open.length === 3 ? <p className="mu">{t("rn.threeEnough")}</p> : null}
      <div className="row wrap" style={{ gap: 8 }}>
        <Btn onClick={() => goTeam("spaces")}>{t("rn.changeSpaces")}</Btn>
        <Btn icon="plus" onClick={() => goTeam("space", "new")}>{t("rn.addSpace")}</Btn>
      </div>
    </section>
  );
}
function LoadSample({ port }: { port: TeamPort }) {
  const { t } = useI18n();
  const save = useSave();
  return (
    <section className="col rn-line" style={{ paddingTop: 22, gap: 10 }}>
      <h2 className="h3">{t("rn.lookAround")}</h2>
      <p className="mu">{t("rn.lookAroundSub")}</p>
      <Btn className="start" busy={save.busy} onClick={() => void save.run(() => port.setSample(true))}>{t("rn.loadSample")}</Btn>
      {save.failed}
    </section>
  );
}
export function SampleBand({ port, onGone }: { port: TeamPort; onGone?: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [sure, setSure] = useState(false);
  return (
    <div className="band" role="status">
      <div className="wide row wrap" style={{ gap: 18 }}>
        <Icon name="info" />
        <p className="grow"><b className="b">{t("rn.isSample")}</b> {t("rn.isSampleSub")}</p>
        <Btn onClick={() => setSure(true)}>{t("rn.removeIt")}</Btn>
      </div>
      {sure ? <Ask title={t("rn.removeSample")} label={t("rn.removeIt")} busy={save.busy} failed={save.failed} onClose={() => setSure(false)} onDo={() => void save.run(() => port.setSample(false), () => { setSure(false); onGone?.(); })}><p>{t("rn.removeSampleSub")}</p></Ask> : null}
    </div>
  );
}
