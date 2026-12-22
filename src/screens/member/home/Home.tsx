/** What came since somebody was last here, what is next, and, once, how it begins. */
import { useEffect, useMemo, useState } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { WithAside } from "../../../components/Shell.tsx";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Chips, Go } from "../../../components/ui.tsx";
import type { Community, Me, Space } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { idOf, str, yes, type Row } from "../../../data/core/rows.ts";
import { newestAnswers } from "../../../data/talk/answers.ts";
import { shelvesOf, startOf } from "../../../data/talk/events.ts";
import { isNew, readOn } from "../../../data/talk/feed.ts";
import { byHidden } from "../../../data/talk/hidden.ts";
import { newOnes, readForMe, type ForMe } from "../../../data/talk/news.ts";
import { offerFor } from "../../../data/talk/offer.ts";
import { readMembers } from "../../../data/talk/members.ts";
import { startVisit } from "../../../data/talk/visit.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { app, go, refreshMe } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useEvents } from "../events/Events.tsx";
import { NextCard } from "../events/pieces.tsx";
import { useReply } from "../events/useReply.ts";
import { usePrice } from "../post/parts/Lack.tsx";
import { AsOf, FreshStrip, LateNote, PausedNote } from "../post/parts/Notes.tsx";
import { Posts } from "../post/parts/Posts.tsx";
import { useFeed } from "../post/parts/useFeed.ts";
import { useTalk, type Talk } from "../post/parts/useTalk.ts";
import { ForMeLine } from "../replies/ForMe.tsx";
import { askedOf, FirstThing, Letter, letterOf } from "./FirstVisit.tsx";
import { sinceText } from "./since.ts";
import "../post/parts/talk.css";

const firstName = (me: Me) => (me.card?.name ?? me.name ?? "").trim().split(/\s+/)[0] ?? "";
const WIDE = "(min-width: 768px)";

/** Who came in the last days, of those who chose to be found. Not on a phone, where the page is about what was written. */
function NewHere({ port, me }: { port: MemberPort; me: Me }) {
  const { t } = useI18n();
  const [wide] = useState(() => typeof matchMedia === "undefined" || matchMedia(WIDE).matches);
  const read = useAsync(async () => (wide ? (await readMembers(port)).filter((m) => m.personId !== me.id && m.since !== null && port.now() - Date.parse(m.since) < 7 * 86_400_000).sort((a, b) => Date.parse(b.since!) - Date.parse(a.since!))[0] : undefined), [port, me.id, wide]);
  if (read.status !== "ready" || read.value === undefined) return null;
  const m = read.value;
  return (
    <section className="col" style={{ gap: 6 }}>
      <h2 className="lab">{t("home.newHere")}</h2>
      <p><Go href={hrefOf("card", m.cardId)} onGo={() => go("card", m.cardId)} className="b">{t("home.sayHelloTo", { name: m.name.split(" ")[0]! })}</Go></p>
      {m.place !== null || m.about !== null ? <p className="s mu" dir="auto">{[m.place, m.about].filter((x) => x !== null).join(". ")}</p> : null}
    </section>
  );
}
/** Once, at the end, for somebody without a level: what the first one opens. */
function Offer({ port, spaces }: { port: MemberPort; spaces: readonly Space[] }) {
  const { t } = useI18n();
  const price = usePrice();
  const space = spaces.find((s) => s.lacks !== null && s.lacks.levels.length > 0);
  const paying = spaces.some((s) => s.access === "levels" && s.lacks === null);
  const offer = useAsync(async () => (space === undefined || paying ? null : offerFor(port, space)), [port, space, paying]);
  if (offer.status !== "ready" || offer.value === null || space === undefined) return null;
  const o = offer.value;
  return (
    <section className="col" style={{ borderTop: "1px solid var(--border-strong)", paddingTop: 20, gap: 8 }}>
      <h2 className="h3">{t("home.partOf", { space: space.name, level: o.name })}</h2>
      <p className="mu">{price(o)}</p>
      <Btn className="start" onClick={() => go("space", space.id)}>{t("tk.lookAt", { level: o.name })}</Btn>
    </section>
  );
}
function ForMePanel({ port, title, list, talk, spaces }: { port: MemberPort; title: string; list: readonly ForMe[]; talk: Talk; spaces: readonly Space[] }) {
  const { t } = useI18n();
  return (
    <section className="yellow col" style={{ gap: 4 }}>
      <h2 className="h3">{title}</h2>
      {list.slice(0, 3).map((x) => <ForMeLine key={x.id} port={port} item={x} talk={talk} spaces={spaces} />)}
      {list.length > 3 ? <Btn kind="line" className="start" onClick={() => go("replies")}>{t("home.allForYou", { n: list.length })}</Btn> : null}
    </section>
  );
}
/** The newest answers of all, for somebody who follows the talk and not the posts. */
function NewAnswers({ port, talk, spaces, me }: { port: MemberPort; talk: Talk; spaces: readonly Space[]; me: Me }) {
  const { t } = useI18n();
  const read = useAsync(() => newestAnswers(port), [port]);
  if (read.status === "loading") return <Loading />;
  if (read.status === "error") return <Offline onRetry={read.reload} />;
  const rows = read.value.filter((r) => !byHidden(talk.hidden, r) && idOf(r["person_id"]) !== me.id && spaces.some((s) => s.id === idOf(r["space_id"]) && s.lacks === null)).slice(0, 20);
  if (rows.length === 0) return <Nothing title={t("home.noAnswers")} />;
  return <div>{rows.map((r) => <ForMeLine key={String(r["id"])} port={port} talk={talk} spaces={spaces} item={{ id: String(r["id"]), kind: "answer", at: String(r["created_at"]), spaceId: idOf(r["space_id"]) ?? "", postId: idOf(r["post_id"]), row: r, post: null }} />)}</div>;
}

function Inside({ port, community, me, spaces }: { port: MemberPort; community: Community; me: Me; spaces: readonly Space[] }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { talk, failed, reload } = useTalk(port, me);
  const since = me.seenBefore;
  const feed = useFeed(port, spaces, useMemo(() => talk?.hidden ?? new Map<string, string>(), [talk?.hidden]), { since });
  const events = useEvents(port);
  const coming = useReply(port, me, events.reload);
  const [tab, setTab] = useState<"posts" | "answers">("posts");
  const [done, setDone] = useState(false);
  const has = !feed.loading && talk !== null;
  const forMe = useAsync(async () => (has ? (await readForMe(port, { known: feed.all, hidden: talk.hidden, answers: ANSWERS, me: me.id })).list : null), [port, has, me.id, feed.fresh]);
  const mine = (forMe.status === "ready" ? (forMe.value ?? []) : []).filter((x) => spaces.some((s) => s.id === x.spaceId && s.lacks === null));
  const fresh = since === null ? [] : newOnes(mine, since);
  const known = forMe.status === "ready" && forMe.value !== null;
  useEffect(() => {
    if (known) app.set({ news: fresh.length });
  }, [known, fresh.length]);
  // The first time only: back to the very first posts, where the letter and the first question are.
  const begun = useAsync(async () => (since === null && has ? (await readOn(port, { rows: feed.all, read: feed.all.length, more: feed.more }, () => true, 200)).rows : null), [port, has, since === null]);
  if (feed.failed || (failed && talk === null)) return <><h1 className="vh">{t("nav.home")}</h1><Offline onRetry={() => { feed.reload(); reload(); }} /></>;
  if (!has || (since === null && begun.status === "loading")) return <><h1 className="vh">{t("nav.home")}</h1><Loading /></>;

  const next = shelvesOf((events.rows ?? []).filter((e) => spaces.some((s) => s.id === idOf(e["space_id"]) && s.lacks === null)), port.now()).next;
  const notes = (
    <>
      <FreshStrip n={feed.fresh} onShow={feed.showFresh} />
      <AsOf at={feed.asOf} />
      <PausedNote me={me} />
      <LateNote port={port} on={spaces.some((s) => s.access === "levels" && s.lacks === null)} />
    </>
  );
  const nextCard = next === null ? null : <NextCard event={next} zone={me.timeZone} coming={coming} writes={me.standing === "active"} />;

  if (since === null) {
    const all = (begun.status === "ready" ? begun.value : null) ?? feed.all;
    const letter = letterOf(all, spaces);
    const rest = feed.rows.filter((r) => String(r["id"]) !== String(letter?.["id"]));
    return (
      <div className="m-main">
        <h1 className="h1">{done ? t("home.in") : firstName(me) === "" ? t("home.hello") : t("home.helloName", { name: firstName(me) })}</h1>
        {notes}
        <div className="tk-two">
          {done || letter === undefined ? null : <Letter port={port} row={letter} talk={talk} />}
          <div className="col" style={{ gap: 28 }}>
            {done || letter !== undefined || community.about === null ? null : <p className="p" dir="auto">{community.about}</p>}
            {me.standing !== "active" ? null : done ? <p>{t("home.inSub")}</p> : <FirstThing port={port} me={me} spaces={spaces} row={askedOf(all, spaces)} talk={talk} onDone={() => { setDone(true); window.scrollTo?.(0, 0); }} />}
            {nextCard}
          </div>
        </div>
        {rest.length > 0 ? (
          <section className="col narrow">
            <h2 className="h2">{t("home.whatsOn")}</h2>
            <Posts port={port} talk={talk} spaces={spaces} community={community} rows={rest} />
            {feed.more ? <Btn className="tk-mid" busy={feed.busy} onClick={feed.older}>{t("tk.older")}</Btn> : null}
          </section>
        ) : null}
      </div>
    );
  }

  const newer = (r: Row) => isNew(r, since) && (yes(r["by_team"]) || idOf(r["person_id"]) !== me.id);
  const [fresher, older] = [feed.rows.filter((r) => isNew(r, since)), feed.rows.filter((r) => !isNew(r, since))];
  const all = feed.all.filter(newer).filter((r) => !byHidden(talk.hidden, r));
  const questions = all.filter((r) => r["kind"] === "question").length;
  const said = sinceText(t, f, locale, since, port.now());
  const many = all.length > 10;
  const lists = { port, talk, spaces, community };
  return (
    <WithAside aside={<>{nextCard}<NewHere port={port} me={me} /></>}>
      <h1 className="vh">{t("nav.home")}</h1>
      {notes}
      {fresh.length > 0 ? <ForMePanel port={port} title={said.since} list={fresh} talk={talk} spaces={spaces} /> : null}
      {many ? (
        <div className="col" style={{ gap: 4 }}>
          {fresh.length > 0 ? null : <h2 className="h2">{said.since}</h2>}
          <p>{t(feed.more && fresher.length === feed.rows.length && isNew(feed.all.at(-1)!, since) ? "home.countMore" : "home.count", { n: all.length, q: questions })}</p>
          <p className="s mu">{t("home.newestFirst")}</p>
        </div>
      ) : null}
      {ANSWERS ? <Chips label={t("home.which")} value={tab} onPick={setTab} options={[{ value: "posts", label: t("home.newPosts") }, { value: "answers", label: t("home.newAnswers") }]} /> : null}
      {tab === "answers" ? <NewAnswers port={port} talk={talk} spaces={spaces} me={me} /> : feed.rows.length === 0 ? <Nothing title={t("sp.empty")}>{t("sp.emptySub")}</Nothing> : (
        <>
          {fresher.length === 0 ? (
            <div className="col" style={{ gap: 6 }}>
              <h2 className="h2">{said.nothing}</h2>
              {next !== null ? <p>{f.when(new Date(startOf(next)).toISOString())}: <Go href={hrefOf("event", String(next["id"]))} onGo={() => go("event", String(next["id"]))}><bdi>{str(next["title"])}</bdi></Go></p> : null}
            </div>
          ) : (
            <section className="col" style={{ gap: 20 }}>
              {many || fresh.length > 0 ? <h2 className="vh">{t("home.newPosts")}</h2> : <h2 className="h2">{said.since}</h2>}
              <Posts {...lists} rows={fresher} />
            </section>
          )}
          {older.length > 0 ? (
            <section className="col" style={{ gap: 20 }}>
              {fresher.length === 0 ? <h2 className="h3">{t("home.earlier")}</h2> : <h2 className="tk-seen" style={{ font: "400 15px/1.4 var(--font-text)", letterSpacing: 0 }}><span>{t("home.seen", { when: f.when(since) })}</span></h2>}
              <Posts {...lists} rows={older} large={fresher.length === 0} />
            </section>
          ) : null}
          {feed.more ? <Btn className="tk-mid" busy={feed.busy} onClick={feed.older}>{t("tk.older")}</Btn> : null}
        </>
      )}
      <Offer port={port} spaces={spaces} />
    </WithAside>
  );
}

export default function Home({ port, community, me, spaces }: MemberScreenProps) {
  const { t } = useI18n();
  // First whether this is a new visit: what is new depends on it.
  const [counted, setCounted] = useState(false);
  useEffect(() => {
    let live = true;
    startVisit(port).then((fresh) => (fresh ? refreshMe() : undefined), () => undefined).finally(() => live && setCounted(true));
    return () => {
      live = false;
    };
  }, [port]);
  if (me === null) return null;
  if (!counted) return <><h1 className="vh">{t("nav.home")}</h1><Loading /></>;
  return <Inside port={port} community={community} me={me} spaces={spaces} />;
}
