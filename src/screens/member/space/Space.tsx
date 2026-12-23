/** One space: what it is for, what was written, and, where it is not theirs, which level holds it. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { hrefOf } from "../../../app/address.ts";
import { ANSWERS, SEARCH } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Byline } from "../../../components/people.tsx";
import { WithAside } from "../../../components/Shell.tsx";
import { Loading, Note, Nothing, Offline } from "../../../components/States.tsx";
import { Back, Btn, Chips, Find } from "../../../components/ui.tsx";
import type { Community, Me, Space as SpaceOf } from "../../../data/core/community.ts";
import type { Person } from "../../../data/core/cards.ts";
import type { MemberPort, Page } from "../../../data/core/port.ts";
import { idOf, num, str, type Row } from "../../../data/core/rows.ts";
import { shelvesOf } from "../../../data/talk/events.ts";
import { byHidden, type Hidden } from "../../../data/talk/hidden.ts";
import { isWaiting, readPinned, saysAll, spaceOf } from "../../../data/talk/feed.ts";
import { readHelpers } from "../../../data/talk/people.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { EventList, useEvents } from "../events/Events.tsx";
import { NextCard } from "../events/pieces.tsx";
import { useReply } from "../events/useReply.ts";
import { Shelves } from "../library/Library.tsx";
import { AnswerBox } from "../post/parts/AnswerBox.tsx";
import { LackPanel, useLevels } from "../post/parts/Lack.tsx";
import { AsOf, FreshStrip, PausedNote } from "../post/parts/Notes.tsx";
import { PinnedRow, Posts, QuestionRow } from "../post/parts/Posts.tsx";
import { PostText } from "../post/parts/PostText.tsx";
import { useFeed } from "../post/parts/useFeed.ts";
import { useTalk, type Talk } from "../post/parts/useTalk.ts";
import "../post/parts/talk.css";

const NOT_HIDDEN: Hidden = new Map();
/** One's own posts here that somebody hid: why, and what to do about it. */
function HiddenOnes({ port, me, spaceId, talk }: { port: MemberPort; me: Me; spaceId: string; talk: Talk }) {
  const { t } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState<string | null>(null);
  const read = useAsync(async () => {
    const mine = (await port.page("my_posts", { limit: 20 })).rows.filter((r) => r["state"] === "hidden" && spaceOf(r) === spaceId);
    const why = mine.length === 0 ? [] : await port.all("my_hidden_posts");
    return mine.map((post) => ({ post, hide: why.find((h) => idOf(h["post_id"]) === String(post["id"])) ?? null }));
  }, [port, spaceId]);
  if (read.status !== "ready") return null;
  return (
    <>
      {read.value.map(({ post, hide }) => {
        const id = String(post["id"]);
        return (
          <Note key={id} icon="eye-off" title={hide === null ? t("pt.hiddenOwn") : t("pt.hiddenAt", { when: f.when(String(hide["created_at"])) })} action={<><Btn aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{t(open === id ? "sp.hideText" : "sp.showText")}</Btn><Btn onClick={() => go("decisions")}>{t("pt.object")}</Btn></>}>
            {str(hide?.["reason"]) !== null ? <p dir="auto">“{str(hide!["reason"])}”</p> : null}
            <p>{t("pt.hiddenSub")}</p>
            {open === id ? <div className="col" style={{ marginTop: 10 }}><PostText port={port} post={post} door="my_posts" by={me.card?.name ?? ""} named={talk.people.named} /></div> : null}
          </Note>
        );
      })}
    </>
  );
}

/** Who to turn to here: members the team named. */
function KeepsOrder({ port, people, space }: { port: MemberPort; people: readonly Person[]; space: string }) {
  const { t } = useI18n();
  return people.length === 0 ? null : (
    <section className="col" style={{ gap: 12 }}>
      <h2 className="lab">{t("sp.order")}</h2>
      {people.map((p) => <Byline key={p.cardId} port={port} person={p} sub={t("sp.helperIn", { space })} />)}
    </section>
  );
}
/** Looked for in everything of this space, once Adminium searches for a member; null: what is loaded is looked through. */
function useSearch(port: MemberPort, spaceId: string, words: string): Page | null {
  const [still, setStill] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setStill(words), 300);
    return () => clearTimeout(wait);
  }, [words]);
  const read = useAsync(async () => (SEARCH && still.length > 1 ? { still, page: await port.page("feed", { limit: 49, where: { space_id: spaceId }, search: still }) } : null), [port, spaceId, still]);
  return read.status === "ready" && read.value !== null && read.value.still === words ? read.value.page : null;
}

type Filter = "all" | "waiting" | "answered";
function Talking({ port, community, me, spaces, space, head }: { head: ReactNode; port: MemberPort; community: Community; me: Me; spaces: readonly SpaceOf[]; space: SpaceOf }) {
  const { t } = useI18n();
  const { talk, failed, reload } = useTalk(port, me);
  const [filter, setFilter] = useState<Filter>("all");
  const [typed, setTyped] = useState("");
  const words = typed.trim();
  const questions = space.kind === "questions";
  const keep = useCallback((r: Row) => (filter === "all" || (filter === "waiting" ? isWaiting(r) : r["kind"] === "question" && !isWaiting(r))) && (words === "" || saysAll(r, words)), [filter, words]);
  const feed = useFeed(port, spaces, useMemo(() => talk?.hidden ?? NOT_HIDDEN, [talk?.hidden]), { spaceId: space.id, keep });
  const events = useEvents(port);
  const coming = useReply(port, me, events.reload);
  const next = shelvesOf((events.rows ?? []).filter((e) => spaces.some((s) => s.id === idOf(e["space_id"]) && s.lacks === null)), port.now()).next;
  // Asked again whenever the posts are: what the team hid or took down is not left standing.
  const kept = useAsync(() => readPinned(port), [port, feed.all]);
  const helpers = useAsync(() => readHelpers(port), [port]);
  const everywhere = useSearch(port, space.id, words);
  if (feed.failed || (failed && talk === null)) return <>{head}<Offline onRetry={() => { feed.reload(); reload(); }} /></>;
  if (talk === null || feed.loading) return <>{head}<Loading /></>;
  const pinned = words === "" && filter === "all" && kept.status === "ready" ? kept.value.filter((r) => spaceOf(r) === space.id) : [];
  const top = new Set(pinned.map((r) => String(r["id"])));
  const found = everywhere === null ? feed.rows : everywhere.rows.filter((r) => !byHidden(talk.hidden, r));
  const older = everywhere === null && feed.more;
  const rows = found.filter((r) => !top.has(String(r["id"])));
  const order = (helpers.status === "ready" ? (helpers.value.get(space.id) ?? []) : []).flatMap((id) => talk.people.byCard(id) ?? []);
  const plain = words === "" && filter === "all";
  const start = space.mayPost ? <Btn kind="primary" onClick={() => go("write", space.id)}>{t("sp.start")}</Btn> : undefined;
  // An evening with one post in it: that one, large, with the field open under it.
  const only = ANSWERS && plain && !feed.more && feed.rows.length === 1 && space.mayAnswer ? feed.rows[0]! : null;
  const firstWaiting = rows.find(isWaiting);
  return (
    <WithAside aside={next === null && order.length === 0 ? null : <><KeepsOrder port={port} people={order} space={space.name} />{next === null ? null : <NextCard event={next} zone={me.timeZone} coming={coming} writes={me.standing === "active"} />}</>}>
      {head}
      <PausedNote me={me} />
      <FreshStrip n={feed.fresh} onShow={feed.showFresh} />
      <AsOf at={feed.asOf} />
      <HiddenOnes port={port} me={me} spaceId={space.id} talk={talk} />
      {questions && ANSWERS ? <Chips label={t("sp.filter")} value={filter} onPick={setFilter} options={[{ value: "all", label: t("sp.all") }, { value: "waiting", label: t("sp.waiting") }, { value: "answered", label: t("sp.answered") }]} /> : null}
      {feed.rows.length >= 8 || !plain || feed.more ? <Find label={t("sp.search", { space: space.name })} value={typed} onChange={setTyped} /> : null}
      {words !== "" ? (
        <p className="s mu" role="status">
          {found.length === 0 ? null : t("sp.hits", { n: found.length, words })} {older ? t("sp.searched", { n: feed.all.length }) : null}
        </p>
      ) : null}
      {rows.length + pinned.length === 0 ? null : <h2 className="vh">{t("se.posts")}</h2>}
      {pinned.map((r) => <PinnedRow key={String(r["id"])} row={r} />)}
      {rows.length === 0 && pinned.length > 0 ? null : found.length === 0 ? (
        words !== "" ? <Nothing title={t("sp.noHit", { words, space: space.name })} action={<>{SEARCH ? <Btn onClick={() => go("search")}>{t("sp.everywhere")}</Btn> : null}<Btn onClick={() => setTyped("")}>{t("tk.clear")}</Btn></>} />
          : filter !== "all" ? <Nothing title={t(filter === "waiting" ? "sp.noneWaiting" : "sp.noneAnswered")} />
            : older ? <Nothing title={t("sp.notNew")}>{t("sp.notNewSub")}</Nothing>
              : space.kind === "announcements" || !space.mayPost ? <Nothing title={t("sp.emptyTeam")} action={<Btn onClick={() => go("home")}>{t("nav.home")}</Btn>} />
                : <Nothing title={t("sp.empty")} action={start}>{t("sp.emptySub")}</Nothing>
      ) : only !== null ? (
        <>
          <Posts port={port} talk={talk} spaces={spaces} community={community} rows={[only]} named={false} />
          {(num(only["comments"]) ?? 0) === 0 ? <AnswerBox port={port} me={me.id} people={talk.people} post={{ id: String(only["id"]), spaceId: space.id }} label={t("tk.yourAnswer")} aside={<span className="s mu">{t("pt.first")}</span>} onSent={() => go("post", String(only["id"]))} /> : null}
        </>
      ) : questions ? (
        <div>{rows.map((r) => <QuestionRow key={String(r["id"])} port={port} row={r} talk={talk} marked={ANSWERS && r === firstWaiting} />)}</div>
      ) : (
        <Posts port={port} talk={talk} spaces={spaces} community={community} rows={rows} named={false} />
      )}
      {older ? <Btn className="tk-mid" busy={feed.busy} onClick={feed.older}>{t("tk.older")}</Btn> : null}
    </WithAside>
  );
}

function EventSpace({ port, me, spaces, space }: { port: MemberPort; me: Me; spaces: readonly SpaceOf[]; space: SpaceOf }) {
  const events = useEvents(port);
  const coming = useReply(port, me, events.reload);
  return events.failed ? <Offline onRetry={events.reload} /> : events.rows === null ? <Loading /> : <EventList port={port} me={me} spaces={spaces} spaceId={space.id} coming={coming} rows={events.rows} more={events.more} onOlder={events.older} calendar={false} />;
}

export default function Space({ port, community, me, spaces, rest }: MemberScreenProps) {
  const { t } = useI18n();
  const space = spaces.find((s) => s.id === rest && s.kind !== "members");
  const back = <div className="only-phone"><Back href={hrefOf("spaces")} onGo={() => go("spaces")}>{t("nav.spaces")}</Back></div>;
  if (me === null) return null;
  if (space === undefined)
    return (
      <div className="m-main narrow">
        {back}
        <h1 className="h1">{t("sp.closed")}</h1>
        <Nothing title={t("sp.closedSub")} action={<><Btn kind="primary" onClick={() => go("home")}>{t("nav.home")}</Btn><Btn onClick={() => go("account")}>{t("nav.you")}</Btn></>} />
      </div>
    );
  const head = (
    <>
      {back}
      <header className="row wrap between" style={{ alignItems: "flex-end", gap: 16 }}>
        <div className="col grow" style={{ gap: 8, minWidth: "min(300px, 100%)" }}>
          <h1 className="h1" dir="auto">{space.name}</h1>
          {space.about !== null ? <p className="mu" dir="auto">{space.about}</p> : null}
          {space.lacks === null ? <p className="s su"><ForWhom space={space} port={port} /></p> : null}
        </div>
        {space.mayPost ? <Btn kind="primary" onClick={() => go("write", space.id)}>{t(space.kind === "questions" && ANSWERS ? "sp.ask" : "nav.write")}</Btn> : null}
      </header>
    </>
  );
  if (space.lacks !== null) return <div className="m-main narrow">{head}<LackPanel port={port} community={community} me={me} space={space} /></div>;
  if (space.kind === "library" || space.kind === "events")
    return (
      <div className="m-main narrow">
        {head}
        <PausedNote me={me} />
        {space.kind === "library" ? <Shelves port={port} me={me} spaces={spaces} spaceId={space.id} /> : <EventSpace port={port} me={me} spaces={spaces} space={space} />}
      </div>
    );
  return <Talking key={space.id} port={port} community={community} me={me} spaces={spaces} space={space} head={head} />;
}
/** "Open to everybody here", "Harbour and Studio", "By invitation". */
function ForWhom({ space, port }: { space: SpaceOf; port: MemberPort }) {
  const { t } = useI18n();
  const opens = useAsync(async () => {
    if (space.access !== "levels") return [];
    const [rows, levels] = await Promise.all([port.all("level_spaces"), port.all("levels")]);
    const on = new Set(rows.filter((r) => idOf(r["space_id"]) === space.id).map((r) => idOf(r["level_id"])));
    return levels.filter((l) => on.has(String(l["id"]))).map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "" }));
  }, [port, space.id, space.access]);
  const levels = useLevels({ ...space, lacks: { levels: opens.status === "ready" ? opens.value : [] } });
  if (space.kind === "questions" && space.access === "levels" && levels !== "") return <>{t("sp.questions", { levels })}</>;
  return <>{space.access === "all" ? t("sp.forAll") : space.access === "invited" ? t("sp.invited") : levels === "" ? null : t("space.partOf", { levels })}</>;
}
