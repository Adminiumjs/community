/** The people who chose to be here, by name. The team is always here. */
import { useEffect, useMemo, useState, type ReactNode } from "react";

import type { MemberScreenProps } from "../../../app/screens.ts";
import { PersonName, PersonPicture } from "../../../components/people.tsx";
import type { Person } from "../../../data/core/cards.ts";
import { Loading, Nothing, Offline } from "../../../components/States.tsx";
import { Btn, Chips, Find, Tag } from "../../../components/ui.tsx";
import type { MemberPort } from "../../../data/core/port.ts";
import type { Me } from "../../../data/core/community.ts";
import { str } from "../../../data/core/rows.ts";
import { keep, readKept } from "../../../data/talk/drafts.ts";
import { askedKey, called, FEW, nextMembers, NOBODY_YET, readKeepers, readMyCard, type Listed, type Tile } from "../../../data/talk/members.ts";
import { readHelpers, team } from "../../../data/talk/people.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go, say } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useTrouble } from "../post/parts/trouble-words.ts";
import "../post/parts/talk.css";

/** Asked once, and neither answer is marked: being found is their choice. */
function AskToBeListed({ port, me, onYes }: { port: MemberPort; me: Me; onYes: () => void }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [asked, setAsked] = useState(() => readKept(askedKey(me.id)) !== null);
  const [busy, setBusy] = useState(false);
  const card = useAsync(() => readMyCard(port), [port]);
  if (asked || card.status !== "ready" || card.value === null || card.value.listed || card.value.state !== "shown") return null;
  const answer = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) await port.change("change_card", card.value!.id, { listed: true });
      keep(askedKey(me.id), "1");
      setAsked(true);
      say(t(on ? "mb.nowListed" : "mb.notListed"));
      if (on) onYes();
    } catch (error) {
      say(words(troubleOf(error, port.now())));
    }
    setBusy(false);
  };
  return (
    <section className="yellow row wrap between">
      <div style={{ flex: "1 1 280px" }}><h2 className="h3">{t("mb.ask")}</h2><p style={{ maxWidth: "52ch" }}>{t("mb.askSub")}</p></div>
      <div className="row wrap"><Btn kind="line" disabled={busy} onClick={() => void answer(true)}>{t("mb.yes")}</Btn><Btn kind="line" disabled={busy} onClick={() => void answer(false)}>{t("mb.no")}</Btn></div>
    </section>
  );
}
type Filter = "all" | "team" | "helpers" | "new";
const AT_ONCE = 40;
const NOBODY: ReadonlySet<string> = new Set();
const NONE: readonly Tile[] = [];
export default function Members({ port, me }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(AT_ONCE);
  const read = useAsync(async () => {
    const [first, crew, helpers] = await Promise.all([nextMembers(port, NOBODY_YET), team(port), readHelpers(port)]);
    const helping = new Set([...helpers.values()].flat());
    return { first, crew, helping, keepers: await readKeepers(port, [...helping]) };
  }, [port]);
  // The list a page at a time. Whoever looks for who is new has it read on as far as that needs.
  const [on, setOn] = useState<{ of: Listed; now: Listed } | null>(null);
  const first = read.status === "ready" ? read.value.first : NOBODY_YET;
  const listed = on !== null && on.of === first ? on.now : first;
  const [reading, setReading] = useState<"no" | "yes" | "failed">("no");
  const month = f.dayOf(new Date(port.now()).toISOString()).slice(0, 7);
  const oldest = listed.tiles.at(-1)?.since ?? null;
  const goOn = read.status === "ready" && listed.more && filter === "new" && oldest !== null && f.dayOf(oldest).startsWith(month);
  const next = async () => {
    setReading("yes");
    try {
      setOn({ of: first, now: await nextMembers(port, listed) });
      setReading("no");
    } catch {
      setReading("failed");
    }
  };
  useEffect(() => {
    if (goOn && reading === "no") void next();
  });
  // By name once everybody is there; until then whoever came last stands first.
  const members = useMemo(() => (listed.more ? listed.tiles : [...listed.tiles].sort((a, b) => a.name.localeCompare(b.name))), [listed]);
  // Adminium looks through a list that is not all here, once whoever types has stopped for a moment.
  const words = typed.trim();
  const [still, setStill] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setStill(words), 300);
    return () => clearTimeout(wait);
  }, [words]);
  const search = listed.more ? still : "";
  const found = useAsync(async () => (search === "" ? null : { search, tiles: (await nextMembers(port, NOBODY_YET, search)).tiles }), [port, search]);
  const looks = listed.more && words !== "" && filter === "all";
  const there = found.status === "ready" && found.value?.search === words ? found.value.tiles : null;
  const keepers = read.status === "ready" ? read.value.keepers : NONE;
  const crew = read.status === "ready" ? read.value.crew : [];
  const helping = read.status === "ready" ? read.value.helping : NOBODY;
  const hits = useMemo(() => looks ? (there ?? NONE) : (filter === "helpers" ? keepers : members).filter((m) => filter !== "team" && (filter !== "new" || (m.since !== null && f.dayOf(m.since).startsWith(month))) && (typed.trim() === "" || called(m.name, typed))), [looks, there, members, keepers, filter, typed, month, f]);
  const team_ = crew.filter((c) => filter !== "new" && filter !== "helpers" && (typed.trim() === "" || called(str(c["name"]) ?? "", typed)));
  const few = !listed.more && members.length < FEW;
  const about = (m: Tile) => (
    <>
      {m.place !== null ? <p className="mu" dir="auto">{m.place}</p> : null}
      {m.askMe !== null ? <p dir="auto">{t("mb.askMe", { what: m.askMe })}</p> : null}
      {m.helped > 0 ? <p className="s mu">{m.helped === 1 ? t("mb.helpedOne") : t("mb.helped", { n: m.helped })}</p> : null}
    </>
  );
  return (
    <div className="m-main">
      <h1 className="h1">{t("nav.members")}</h1>
      {me !== null ? <AskToBeListed port={port} me={me} onYes={read.reload} /> : null}
      {read.status === "error" ? <Offline onRetry={read.reload} /> : read.status === "loading" ? <Loading /> : (
        <>
          {few ? <p>{t("mb.few")}</p> : (
            <div className="row wrap between">
              <div className="tk-find"><Find label={t("mb.find")} value={typed} onChange={(v) => { setTyped(v); setShown(AT_ONCE); }} /></div>
              <Chips label={t("sp.filter")} value={filter} onPick={(v) => { setFilter(v); setShown(AT_ONCE); }} options={[{ value: "all", label: t("mb.everybody") }, { value: "team", label: t("person.team") }, ...(keepers.length > 0 ? [{ value: "helpers" as const, label: t("mb.helpers") }] : []), { value: "new", label: t("mb.new") }]} />
            </div>
          )}
          {hits.length + team_.length === 0 && looks && found.status === "error" ? <Offline onRetry={found.reload} /> : hits.length + team_.length === 0 && ((goOn && reading !== "failed") || (looks && there === null)) ? <Loading /> : hits.length + team_.length === 0 ? (
            typed.trim() !== "" ? <Nothing title={t("mb.nobody", { name: typed.trim() })} action={<Btn onClick={() => setTyped("")}>{t("tk.clear")}</Btn>}>{t("mb.nobodySub")}</Nothing> : <Nothing title={t("mb.noneNew")} />
          ) : (
            <div className="tk-people" role="region" aria-label={t("nav.members")}>
              {team_.map((c) => {
                const url = port.picture("team", c, "picture");
                return <Somebody key={`t${String(c["id"])}`} port={port} person={{ cardId: null, name: str(c["name"]), team: true, picture: url === null ? null : { url }, helped: 0 }}><p dir="auto" className="clamp" style={{ WebkitLineClamp: 2 }}>{str(c["about"])}</p></Somebody>;
              })}
              {hits.slice(0, shown).map((m) => <Somebody key={m.cardId} port={port} person={{ cardId: m.cardId, name: m.name, team: false, picture: m.picture ? { cardId: m.cardId } : null, helped: m.helped }} helper={helping.has(m.cardId)}>{about(m)}</Somebody>)}
            </div>
          )}
          {reading === "failed" ? <Offline onRetry={() => void next()} /> : hits.length > shown || (listed.more && filter === "all" && typed.trim() === "") ? <Btn className="tk-mid" busy={reading === "yes"} onClick={() => { setShown(shown + AT_ONCE); if (listed.more && hits.length <= shown + AT_ONCE) void next(); }}>{t("mb.more")}</Btn> : null}
          <p className="s mu">{t("mb.sub")}</p>
          {me !== null && me.card !== null ? <p><Btn icon="user-round" onClick={() => go("card", me.card!.id)}>{t("mb.mine")}</Btn></p> : null}
        </>
      )}
    </div>
  );
}
const HelperTag = () => <Tag>{useI18n().t("mb.helper")}</Tag>;
/** A picture as wide as its place, and what they chose to say under it; on a phone beside it. */
const Somebody = ({ port, person, helper = false, children }: { port: MemberPort; person: Person; helper?: boolean; children: ReactNode }) => (
  <article className="tk-person">
    <PersonPicture port={port} person={person} size={84} />
    <div className="grow">
      <h2 className="tk-who row wrap" style={{ gap: "4px 8px" }}><PersonName person={person} />{helper ? <HelperTag /> : null}</h2>
      {children}
    </div>
  </article>
);
