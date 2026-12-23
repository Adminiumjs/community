/**
 * The people at the door, one at a time and longest first: what they wrote, and a yes or a no. The next one comes by itself.
 * A no goes out with a sentence only if somebody writes one, and never with another reason.
 */
import { useEffect, useRef, useState } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Btn, Check, TextBox } from "../../../components/ui.tsx";
import { decide, decideAll, KEPT_DAYS, letInAfterAll, MANY, mayAnswer, NOTE, readDoor, type Answered, type Asking, type Door, type SaidNo } from "../../../data/people/approve.ts";
import { firstName } from "../../../data/run/who.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { matchLanguage } from "../../../i18n/languages.ts";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { tell, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { FacePic, useMoment, useNamed } from "../member/shared.tsx";
import { Ask, useSave } from "../settings/parts/shared.tsx";

const PAGE = 50;

export default function Approve({ port }: TeamScreenProps) {
  const { t } = useI18n();
  const version = useTeam((s) => s.version);
  const [most, setMost] = useState(PAGE);
  const held = useAsync(() => readDoor(port, most), [version, most]);
  if (held.status !== "ready") return <Page title={t("pe.approve")}>{held.status === "error" ? <Offline onRetry={held.reload} /> : <Loading />}</Page>;
  const door = held.value;
  return (
    <Page title={t("pe.approve")}>
      {door.asking.length === 0 ? (
        <section className="col" style={{ gap: 6 }}>
          <h2 style={{ fontSize: 26 }}>{t("pe.nobodyWaits")}</h2>
          <p className="mu">{t(door.joining === "open" ? "pe.nobodySubOpen" : "pe.nobodySub")}</p>
        </section>
      ) : <Waiting port={port} door={door} onMore={door.asking.length < door.total ? () => setMost(most + PAGE) : null} />}
      {door.refused.length > 0 ? <Refused port={port} list={door.refused} /> : null}
    </Page>
  );
}

/** The two rules by the names Adminium has for them: it is there that somebody looks for them. */
const RULES = ["Let people in while anyone may join", "Let people in with an invitation"];
function RulesOff({ port }: { port: TeamPort }) {
  const { t, locale } = useI18n();
  const names = useAsync(async () => {
    const tag = (await port.adminLanguage().catch(() => null)) ?? locale;
    const own = ((await import(`../../../../translations/manifest/${matchLanguage(tag) ?? "en-US"}.json`)) as { default: Record<string, string> }).default;
    return RULES.map((r) => own[r] ?? r);
  }, [locale]);
  if (names.status !== "ready") return null;
  const rules = new Intl.ListFormat(locale, { type: "conjunction" }).format(names.value.map((words) => t("common.quote", { words })));
  return <>{t("pe.ruleOffSub", { rules })}</>;
}
function Waiting({ port, door, onMore }: { port: TeamPort; door: Door; onMore: (() => void) | null }) {
  const { t } = useI18n();
  const when = useMoment(port);
  const named = useNamed();
  const said = useSaid();
  const { run, busy, failed } = useSave();
  const [at, setAt] = useState<string | null>(null);
  const [several, setSeveral] = useState<Set<string> | null>(null);
  const [asking, setAsking] = useState(false);
  const { asking: list, total } = door;
  const one = list.find((a) => a.id === at) ?? list[0]!;
  const chosen = several === null ? [] : list.filter((a) => several.has(a.id));
  const all = (ids: string[], answer: "active" | "refused") =>
    run(() => decideAll(port, ids, answer), ({ done, already }) => {
      setSeveral(null);
      setAsking(false);
      tell([t("pe.didAll", { n: done }), ...(already === 0 ? [] : [t("pe.didSome", { n: already })])].join(" "));
    });
  const toggle = (id: string) => setSeveral((now) => {
    const next = new Set(now);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  return (
    <>
      {door.ruleOff ? (
        <Note tone="warn" icon="triangle-alert" title={t("pe.ruleOff", { n: total })} action={<Btn busy={busy} onClick={() => void all(list.map((a) => a.id), "active")}>{t("pe.letAll", { n: list.length })}</Btn>}>
          <RulesOff port={port} />{port.me().role === "owner" ? null : ` ${t("pe.ruleOffAsk")}`}
        </Note>
      ) : null}
      {total >= MANY ? (
        <div className="row wrap between">
          <p style={{ fontSize: 20 }}><b className="b">{t("pe.manyWait", { n: total })}</b> {t("pe.longestFirst")}</p>
          <Btn onClick={() => setSeveral(several === null ? new Set() : null)}>{t(several === null ? "pe.chooseSeveral" : "pe.chooseOne")}</Btn>
        </div>
      ) : null}
      {several !== null ? (
        <div className="col" style={{ maxWidth: 760 }}>
          <ul>
            {list.map((a) => (
              <li key={a.id} style={{ borderTop: "1px solid var(--border-strong)", paddingBlock: 8 }}>
                <Check checked={several.has(a.id)} onChange={() => toggle(a.id)} label={named(a.name)} sub={<>{t("pe.since", { when: when(a.at) })}{a.answers.map((x, i) => <span key={i} className="clamp" dir="auto" style={{ color: "var(--fg)", marginTop: 4 }}>{t("pe.quote", { text: x.answer })}</span>)}</>} />
              </li>
            ))}
          </ul>
          <div className="pe-bar sticks">
            <p className="b grow" role="status">{t("pe.chosen", { n: chosen.length })}</p>
            <Btn kind="primary" icon="check" busy={busy && !asking} disabled={chosen.length === 0} onClick={() => void all(chosen.map((a) => a.id), "active")}>{t("pe.letNIn", { n: chosen.length })}</Btn>
            <Btn disabled={chosen.length === 0} onClick={() => setAsking(true)}>{t("pe.nNo", { n: chosen.length })}</Btn>
          </div>
          {asking ? null : failed}
        </div>
      ) : (
        <div className="pe-side">
          <nav className="not-phone" aria-label={t("pe.people")}>
            <ul>
              {list.map((a) => (
                <li key={a.id}>
                  <button type="button" className="pe-pick" aria-current={a.id === one.id ? "true" : undefined} onClick={() => setAt(a.id)}>
                    <FacePic port={port} name={a.name} picture={null} size={40} />
                    <span className="grow"><span className="pe-who">{named(a.name)}</span><span className="s mu" style={{ display: "block" }}>{t("pe.since", { when: when(a.at) })}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="col" style={{ gap: 16 }}>
            <p className="mu only-phone">{t("pe.oneOf", { n: list.indexOf(one) + 1, total })}</p>
            <Request key={one.id} port={port} one={one} first={at === null} onDone={(answer, to) => { setAt(list[list.indexOf(one) + 1]?.id ?? list.find((a) => a.id !== one.id)?.id ?? null); tell(said(one.name, answer, to)); }} />
            <p className="mu not-phone">{t("pe.nextComes")}</p>
            <p className="mu s only-phone">{t("pe.teamOnly")}</p>
          </div>
        </div>
      )}
      {onMore === null ? null : <Btn className="start" onClick={onMore}>{t("pe.more")}</Btn>}
      {asking ? <Ask title={t("pe.nNoTitle", { n: chosen.length })} label={t("pe.nNo", { n: chosen.length })} danger busy={busy} failed={failed} onDo={() => void all(chosen.map((a) => a.id), "refused")} onClose={() => setAsking(false)}><p>{t("pe.nNoSub")}</p></Ask> : null}
    </>
  );
}

/** What became of an answer, for the line at the foot of the page. */
const useSaid = () => {
  const { t } = useI18n();
  const named = useNamed();
  return (who: string | null, answer: "active" | "refused", to: Answered): string => {
    const name = named(who);
    if (to.to === "done") return t(answer === "active" ? "pe.isIn" : "pe.isOut", { name });
    if (to.to === "gone" || to.state === "left") return t("pe.askedGone", { name });
    const no = to.state === "refused";
    return to.by === null ? t(no ? "pe.alreadyNo" : "pe.alreadyIn", { name }) : t(no ? "pe.alreadyNoBy" : "pe.alreadyInBy", { name, by: to.by });
  };
};

function Request({ port, one, first, onDone }: { port: TeamPort; one: Asking; first: boolean; onDone: (answer: "active" | "refused", to: Answered) => void }) {
  const { t } = useI18n();
  const when = useMoment(port);
  const name = useNamed()(one.name);
  const { run, busy, failed } = useSave();
  const [no, setNo] = useState(false);
  const [note, setNote] = useState("");
  const head = useRef<HTMLHeadingElement>(null);
  // The one before was answered or chosen away: a reader starts at the next name.
  useEffect(() => void (first ? null : head.current?.focus()), [first]);
  const answer = (to: "active" | "refused") => void run(() => decide(port, one.id, to, note), (got) => onDone(to, got));
  const short = one.name === null ? name : firstName(name);
  const since = when(one.at);
  return (
    <article className="yellow pe-ask" aria-labelledby="pe-ask">
      <div>
        <h2 id="pe-ask" ref={head} tabIndex={-1} style={{ outline: "none" }}>{name}</h2>
        <p style={{ marginTop: 4 }}>{one.wants === null ? t("pe.since", { when: since }) : t("pe.sinceWants", { when: since, level: one.wants.name })}</p>
        {one.namesake === null ? null : <p className="b">{t("pe.namesake", { name: one.namesake })}</p>}
        {one.invitation === null ? null : <p className="s">{t("pe.invited", { name: one.invitation })}</p>}
      </div>
      {one.answers.length === 0 ? <p>{t("pe.noAnswer")}</p> : one.answers.map((a, i) => (
        <div key={i}>
          <p className="s"><bdi>{a.question}</bdi></p>
          <blockquote dir="auto" className={a.answer.length > 160 ? "long" : undefined}>{t("pe.quote", { text: a.answer })}</blockquote>
        </div>
      ))}
      {no ? (
        <form className="col" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); answer("refused"); }}>
          <TextBox label={t("pe.sentenceFor", { name: short })} aside={t("pe.ifYouLike")} value={note} maxLength={NOTE} rows={3} autoFocus onChange={(e) => setNote(e.target.value)} />
          <div className="row wrap" style={{ gap: 10 }}><Btn kind="ink" large type="submit" busy={busy}>{t("pe.sendNo")}</Btn><Btn kind="line" large onClick={() => setNo(false)}>{t("pe.back")}</Btn></div>
          <p className="s">{t("pe.noFinal", { name: short, n: KEPT_DAYS })}</p>
        </form>
      ) : (
        <div className="row wrap" style={{ gap: 10 }}>
          <Btn kind="ink" large icon="check" busy={busy} onClick={() => answer("active")}>{t("pe.letIn")}</Btn>
          <Btn kind="line" large onClick={() => setNo(true)}>{t("pe.notNow")}</Btn>
        </div>
      )}
      {failed}
    </article>
  );
}

function Refused({ port, list }: { port: TeamPort; list: SaidNo[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const when = useMoment(port);
  const named = useNamed();
  const { run, busy, failed } = useSave();
  const said = useSaid();
  const [open, setOpen] = useState<SaidNo | null>(null);
  const name = named(open?.name ?? null);
  return (
    <section className="rn-block" style={{ maxWidth: 1140 }}>
      <h2>{t("pe.saidNo")}</h2>
      <ul>
        {list.map((a) => (
          <li key={a.id} className="rn-line row act">
            <div className="grow">
              <p><b className="b">{named(a.name)}</b> <span className="mu">{a.by === null ? when(a.at) : t("pe.saidNoBy", { when: when(a.at), name: a.by })}</span></p>
              {a.note === null ? null : <p dir="auto">{t("pe.quote", { text: a.note })}</p>}
              <p className="s mu">{t("pe.saidNoKept", { day: f.date(a.until) })}</p>
            </div>
            {mayAnswer(port) ? <Btn aria-label={t("pe.afterAllNamed", { name: named(a.name) })} onClick={() => setOpen(a)}>{t("pe.afterAll")}</Btn> : null}
          </li>
        ))}
      </ul>
      {open === null ? null : (
        <Ask title={t("pe.afterAllTitle", { name })} label={t("pe.afterAll")} busy={busy} failed={failed} onClose={() => setOpen(null)} onDo={() => void run(() => letInAfterAll(port, open.id), (to) => { setOpen(null); tell(said(open.name, "active", to)); })}>
          <p>{t("pe.afterAllSub", { name })}</p>
        </Ask>
      )}
    </section>
  );
}
