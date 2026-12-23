/**
 * Everybody who is in. Those who need somebody stand first, then the newest. The server counts, filters and searches, so the
 * page is the same with sixty people and with five thousand; on the first evening it is a wall of faces.
 */
import { useEffect, useState, type ReactNode } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Chips, Find, Go, Icon, Table, Tag } from "../../../components/ui.tsx";
import { FEW, FILTERS, PAGE, readHead, readMembers, type Filter, type Head, type Member, type Standing } from "../../../data/people/members.ts";
import { TOGETHER } from "../../../data/people/threads.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam, useTeam } from "../../../staff/state.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { FacePic, useMoment, useNamed } from "../member/shared.tsx";
import { NewMessage } from "../threads/NewMessage.tsx";
import { csvOf, everybody, save } from "./list.ts";

export default function Members({ port }: TeamScreenProps) {
  const { t } = useI18n();
  const version = useTeam((s) => s.version);
  const head = useAsync(() => readHead(port), [version]);
  if (head.status !== "ready") return <Page title={t("team.members")}>{head.status === "error" ? <Offline onRetry={head.reload} /> : <Loading />}</Page>;
  const few = head.value.counts.all <= FEW;
  return (
    <Page title={few && head.value.counts.all > 0 ? t(head.value.counts.all === 1 ? "pe.onePerson" : "pe.nPeople", { n: head.value.counts.all }) : t("team.members")}>
      {head.value.asking > 0 ? (
        <Go href={teamHref("approve")} onGo={() => goTeam("approve")} className="yellow plain pe-ask-bar">
          <b className="b grow">{t(head.value.asking === 1 ? "pe.oneAsks" : "pe.nAsk", { n: head.value.asking })}</b><span className="b">{t("pe.look")}</span><Icon name="arrow-right" />
        </Go>
      ) : null}
      {head.value.counts.all === 0 ? (
        <Nothing title={t("pe.nobodyYet")} action={<BringIn port={port} primary />}>{t("pe.nobodyYetSub")}</Nothing>
      ) : few ? <Faces port={port} /> : <Everybody port={port} head={head.value} />}
    </Page>
  );
}
const BringIn = ({ port, primary = false, more = false }: { port: TeamPort; primary?: boolean; more?: boolean }) => {
  const { t } = useI18n();
  return port.me().can("invite_list", "create") ? <Go className={primary ? "btn btn-p" : "btn"} href={teamHref("import")} onGo={() => goTeam("import")}><Icon name="upload" size={18} /><span>{t(more ? "pe.bringMore" : "pe.bringIn")}</span></Go> : null;
};

function Faces({ port }: { port: TeamPort }) {
  const { t } = useI18n();
  const f = useFormat();
  const named = useNamed();
  const version = useTeam((s) => s.version);
  const [write, setWrite] = useState(false);
  const held = useAsync(() => readMembers(port), [version]);
  const today = f.dayOf(new Date(port.now()).toISOString());
  if (held.status !== "ready") return held.status === "error" ? <Offline onRetry={held.reload} /> : <Loading />;
  const { rows } = held.value;
  return (
    <>
      <ul className="pe-faces">
        {rows.map((p) => (
          <li key={p.id}>
            <Go href={teamHref("member", p.id)} onGo={() => goTeam("member", p.id)} className="plain">
              <FacePic port={port} name={p.name} picture={p.picture} size={160} />
              <span><b className="pe-face-name">{named(p.name)}</b><span className="mu" style={{ display: "block" }}>{f.dayOf(p.since) === today ? t("pe.cameAt", { time: f.time(p.since) }) : t("pe.cameOn", { day: f.day(p.since) })}</span><StandingWords s={p.standing} /></span>
            </Go>
          </li>
        ))}
      </ul>
      <div className="row wrap"><BringIn port={port} primary more /><Btn icon="mail" onClick={() => setWrite(true)}>{rows.length === 1 ? t("pe.writeTo", { name: named(rows[0]!.name) }) : t("pe.writeAll", { n: rows.length })}</Btn></div>
      {write ? <NewMessage port={port} to={rows} onClose={() => setWrite(false)} /> : null}
    </>
  );
}

const CHIP: Record<Filter, MessageKey> = { all: "pe.f.all", new: "pe.f.new", quiet: "pe.f.quiet", late: "pe.f.late", paused: "pe.f.paused", banned: "pe.f.banned", helpers: "pe.f.helpers" };

function Everybody({ port, head }: { port: TeamPort; head: Head }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const when = useMoment(port);
  const named = useNamed();
  const version = useTeam((s) => s.version);
  const count = (n: number) => new Intl.NumberFormat(`${locale}-u-nu-latn`).format(n);
  const [filter, setFilter] = useState<Filter>("all");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [pages, setPages] = useState(1);
  const [write, setWrite] = useState<Member[] | null>(null);
  const [out, setOut] = useState<"idle" | "busy" | "failed">("idle");
  // The server is asked once somebody stops typing.
  useEffect(() => {
    const id = setTimeout(() => { setSearch(typed.trim()); setPages(1); }, typed.trim() === "" ? 0 : 250);
    return () => clearTimeout(id);
  }, [typed]);
  const held = useAsync(async () => {
    const rows: Member[] = [];
    let [offset, total]: [number | null, number] = [0, 0];
    for (let i = 0; i < pages && offset !== null; i += 1) {
      const page = await readMembers(port, { filter, search, offset, limit: PAGE });
      rows.push(...page.rows);
      [offset, total] = [page.next, page.total];
    }
    return { rows, total, more: offset !== null, filter, search };
  }, [version, filter, search, pages]);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const day = (at: string) => (f.dayOf(at) === today ? t("pe.today") : port.now() - Date.parse(at) < 120 * 86_400_000 ? f.day(at) : f.dayYear(at));
  const toFile = async () => {
    setOut("busy");
    try {
      const list = await everybody(port, filter, search);
      const words = (s: Standing) => (s === null ? "" : t(STANDING[s.is]));
      save(`members-${today}.csv`, csvOf([t("pe.c.name"), t("pe.c.email"), t("pe.c.level"), t("pe.c.state"), t("pe.c.since"), t("pe.c.seen"), t("pe.c.posts"), t("pe.c.answers")], list.map((p) => [p.name, p.email, p.level ?? t("pe.free"), words(p.standing), f.dayOf(p.since), p.seen === null ? null : f.dayOf(p.seen), p.posts, p.answers])));
      setOut("idle");
    } catch {
      setOut("failed");
    }
  };
  const name = (p: Member) => (
    <Go href={teamHref("member", p.id)} onGo={() => goTeam("member", p.id)} className="plain row pe-name"><FacePic port={port} name={p.name} picture={p.picture} size={28} /><span className="row wrap" style={{ gap: "2px 10px", minWidth: 0 }}><b className="b">{named(p.name)}</b>{p.name === null && p.email !== null ? <bdi className="mu s">{p.email}</bdi> : null}{p.helper ? <Tag>{t("pe.helper")}</Tag> : null}{p.namesake === null ? null : <Tag>{t("pe.namesakeTag")}</Tag>}</span></Go>
  );
  const got = held.status === "ready" ? held.value : null;
  return (
    <>
      <div className="col" style={{ gap: 14 }}>
        <Chips label={t("pe.show")} value={filter} onPick={(v) => { setFilter(v); setPages(1); }} options={FILTERS.filter((v) => v === "all" || v === filter || head.counts[v] > 0).map((v) => ({ value: v, label: <span className="num">{t(CHIP[v])}, {count(head.counts[v])}</span> }))} />
        <div className="row wrap">
          <div className="pe-find"><Find label={t("pe.search")} value={typed} onChange={setTyped} /></div>
          <span className="grow not-phone" />
          {filter === "all" && search === "" ? (port.me().can("posts", "create") ? <Go className="btn" href={teamHref("write")} onGo={() => goTeam("write")}><Icon name="mail" size={18} /><span>{t("pe.writeThem")}</span></Go> : null) : <Btn icon="mail" disabled={got === null || got.rows.length === 0} onClick={() => setWrite(got!.rows.filter((p) => p.standing?.is !== "banned"))}>{t("pe.writeThem")}</Btn>}
          <BringIn port={port} />
          {port.me().role === "owner" ? <Btn icon="download" busy={out === "busy"} onClick={() => void toFile()}>{t("pe.export")}</Btn> : null}
        </div>
        {out === "failed" ? <p className="b danger" role="alert">{t("pe.exportFailed")}</p> : null}
      </div>
      {held.status === "error" ? <Offline onRetry={held.reload} /> : got === null ? <Loading /> : got.rows.length === 0 ? (
        <section className="col" role="status">
          <h2 style={{ fontSize: 26 }}>{got.search === "" ? t("pe.nobodyHere") : t("pe.noHit", { typed: got.search })}</h2>
          {got.search === "" ? null : <Btn className="start" onClick={() => setTyped("")}>{t("pe.clear")}</Btn>}
        </section>
      ) : (
        <>
          <div className="not-phone pe-members">
            <Table
              label={t("team.members")} rows={got.rows} keyOf={(p) => p.id}
              columns={[
                { head: t("pe.c.name"), cell: name },
                { head: t("pe.c.level"), cell: (p) => p.level ?? t("pe.free") },
                { head: t("pe.c.state"), cell: (p) => <StandingWords s={p.standing} /> },
                { head: t("pe.c.since"), cell: (p) => <span className="num">{day(p.since)}</span> },
                { head: t("pe.c.seen"), cell: (p) => <span className="num">{p.seen === null ? t("pe.never") : when(p.seen)}</span> },
                { head: t("pe.c.posts"), cell: (p) => p.posts, end: true },
                ...(got.rows.some((p) => p.answers !== null) ? [{ head: t("pe.c.answers"), cell: (p: Member): ReactNode => p.answers ?? 0, end: true }] : []),
              ]}
            />
          </div>
          <ul className="only-phone">
            {got.rows.map((p) => <li key={p.id} style={{ borderTop: "1px solid var(--border-strong)", paddingBlock: 6 }}>{name(p)}<p className="s mu" style={{ paddingInlineStart: 40 }}>{p.level ?? t("pe.free")} · {p.seen === null ? t("pe.never") : t("pe.lastHere", { when: when(p.seen) })}</p>{p.standing === null ? null : <p className="s" style={{ paddingInlineStart: 40 }}><StandingWords s={p.standing} /></p>}</li>)}
          </ul>
          <div className="row wrap between">
            <p className="mu" role="status">{filter === "quiet" && search === "" ? t("pe.quietSub", { days: head.quietDays }) : <>{t("pe.nOf", { n: count(got.rows.length), total: count(Math.max(got.total, got.rows.length)) })} {got.more && got.total > 500 ? t("pe.searchQuicker") : filter === "all" && search === "" ? t("pe.needsFirst") : null}</>}</p>
            {got.more ? <Btn onClick={() => setPages(pages + 1)}>{t("pe.more")}</Btn> : null}
          </div>
        </>
      )}
      {write === null ? null : <NewMessage port={port} to={write.length > TOGETHER ? write.slice(0, TOGETHER + 1) : write} onClose={() => setWrite(null)} />}
    </>
  );
}

const STANDING: Record<NonNullable<Standing>["is"], MessageKey> = { late: "pe.s.late", paused: "pe.s.paused", banned: "pe.s.banned", trial: "pe.s.trial", ending: "pe.s.ending", quiet: "pe.s.quiet" };
export function StandingWords({ s }: { s: Standing }) {
  const { t } = useI18n();
  const f = useFormat();
  if (s === null) return null;
  const tone = s.is === "late" ? { color: "var(--warn)" } : s.is === "banned" ? { color: "var(--danger)" } : undefined;
  const more = s.is === "late" ? (s.until === null ? null : t("pe.s.openUntil", { day: f.day(s.until) })) : s.is === "paused" || s.is === "ending" ? (s.until === null ? null : t("pe.s.until", { day: f.day(s.until) })) : s.is === "trial" ? t("pe.s.until", { day: f.day(s.until) }) : s.is === "banned" ? (s.at === null ? null : s.moneyOpen ? t("pe.s.moneyOpen", { day: f.day(s.at) }) : f.day(s.at)) : null;
  return <span>{s.is === "quiet" || s.is === "trial" || s.is === "ending" ? t(STANDING[s.is]) : <b className="b" style={tone}>{t(STANDING[s.is])}</b>}{more === null ? null : ` ${more}`}</span>;
}
