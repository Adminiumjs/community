/** The community's own page: what it is, who runs it, what it costs. A visitor sees what the team wrote for visitors, and no more. */
import { createContext, useContext, useState, type ReactNode } from "react";

import { hrefOf } from "../../../app/address.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { Loading, Note, Offline } from "../../../components/States.tsx";
import { Btn, Go, Tag } from "../../../components/ui.tsx";
import { isIn, type Community, type Me } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { readMine, stands } from "../../../data/join/membership.ts";
import { columnsOf, noOrder, readNextOpen, readShop, readTeam, type Level, type OpenEvening, type Shop, type SpaceLine, type TeamLine } from "../../../data/join/offer.ts";
import { hand } from "../../../data/join/handover.ts";
import { want, wanted } from "../../../data/join/wanted.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { apart } from "../../../i18n/word.ts";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { marked } from "../../../lib/marked.ts";
import { go, useApp } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { useMoney } from "../pay/parts/money.ts";
import { useNames } from "../pay/parts/useNames.ts";
import "../pay/parts/join.css";

/** How somebody can come in now. */
export type Door = "free" | "ask" | "invitation" | "shut" | "in" | "waiting" | "out";
export function doorOf(community: Community, me: Me | null, sells: boolean, code: boolean): Door {
  if (isIn(me)) return "in";
  if (me?.standing === "applied") return "waiting";
  if (me !== null && me.standing !== "new") return "out";
  if (community.joining === "approval") return "ask";
  if (community.joining === "invitation") return code ? "free" : "invitation";
  return community.freeJoining || sells ? "free" : "shut";
}
/** The part between stars is marked (`lib/marked.ts`), else the last word. */
function Headline({ text }: { text: string }) {
  const { before, mark, after } = marked(text);
  return <h1 dir="auto" className="of-head">{before}{mark === null ? null : <span className="hl">{mark}</span>}{after}</h1>;
}

export default function Offer({ port, community, me }: MemberScreenProps) {
  const { t } = useI18n();
  const onlyLevels = useApp((s) => s.view) === "levels";
  const read = useAsync(async () => {
    const [shop, team, next, mine] = await Promise.all([readShop(port), readTeam(port).catch(() => []), readNextOpen(port).catch(() => null), port.signedIn() ? readMine(port).catch(() => []) : Promise.resolve([])]);
    return { shop, team, next, held: mine.find(stands)?.plan ?? null };
  }, [port, me?.id, me?.standing]);
  if (read.status === "error") return <><h1 className="vh">{community.name}</h1><Offline onRetry={read.reload} /></>;
  if (read.status === "loading") return <><h1 className="vh">{community.name}</h1><Loading /></>;
  const { shop, team, next, held } = read.value;
  const door = doorOf(community, me, shop.levels.some((l) => noOrder(shop, l) === null), wanted(port.now()).code !== null);
  // A community without a name is not set up yet: nothing of it is there to be told.
  if (door === "shut" && shop.levels.length === 0 && (onlyLevels || community.name === "")) return <div className="of"><NotOpen community={community} page /></div>;
  if (door === "in" || door === "out" || onlyLevels)
    return (
      <div className="of">
        <Levels {...{ port, community, shop, team, door, held }} page />
        {shop.levels.length > 0 ? <GoodToKnow community={community} sells years={shop.levels.some((l) => l.period === "year")} /> : null}
      </div>
    );
  const pictured = shop.spaces.filter((s) => s.picture !== null).slice(0, 4);
  const others = shop.spaces.filter((s) => !pictured.includes(s));
  return (
    <div className="of">
      <section className="of-hero">
        <Headline text={community.tagline ?? community.name} />
        <div className="of-acts">
          <ComeIn door={door} community={community} team={team} />
          {shop.levels.length > 0 && door !== "shut" ? <Go href={hrefOf("levels")} onGo={() => go("levels")} className="btn btn-l">{t("jn.seeLevels")}</Go> : null}
          {shop.levels.length > 0 && community.freeJoining && (door === "ask" || door === "free") ? <p className="mu">{t("jn.freeStart")}</p> : null}
        </div>
      </section>
      {community.cover === null ? null : <div className="of-cover"><img src={community.cover} alt="" /></div>}
      {shop.spaces.length === 0 ? null : <What pictured={pictured} others={others} next={next} />}
      <Owner community={community} team={team} sells={shop.levels.length > 0} />
      {shop.levels.length > 0 ? <Levels {...{ port, community, shop, team, door, held }} /> : door === "free" || door === "ask" ? (
        <section>
          <div className="row wrap between" style={{ borderBlock: "1px solid var(--border-strong)", padding: "clamp(28px, 4vw, 48px) 0", gap: 24 }}>
            <div className="grow" style={{ minWidth: "min(300px, 100%)" }}>
              <h2 className="of-h">{t("jn.place")}</h2>
              <p className="jn-lead">{t("jn.placeSub")}</p>
            </div>
            <ComeIn door={door} community={community} team={team} />
          </div>
        </section>
      ) : null}
      <GoodToKnow community={community} sells={shop.levels.length > 0} years={shop.levels.some((l) => l.period === "year")} />
    </div>
  );
}

function ComeIn({ door, community, team }: { door: Door; community: Community; team: TeamLine[] }) {
  const { t } = useI18n();
  const names = useNames(team);
  const join = () => {
    want({ levelId: null });
    go("join");
  };
  if (door === "free") return <Go href={hrefOf("join")} onGo={join} className="btn btn-p btn-l">{community.joining === "invitation" ? t("nav.join") : community.freeJoining ? t("jn.joinFree") : t("nav.join")}</Go>;
  if (door === "ask") return <Go href={hrefOf("join")} onGo={join} className="btn btn-p btn-l">{t("jn.ask")}</Go>;
  if (door === "invitation") return <div className="card pad"><p className="b">{t("jn.needInvite")}</p><p>{t("jn.needInviteSub")} <Go href={hrefOf("join")} onGo={() => go("join")}>{t("jn.typeCode")}</Go></p></div>;
  if (door === "waiting") return <Note title={t("jn.stillRead")}>{t("jn.stillReadSub", { names: names.or })}</Note>;
  return <NotOpen community={community} />;
}
/** Nobody can come in: nothing is free, and nothing is on sale. */
export function NotOpen({ community, page = false }: { community: Community; page?: boolean }) {
  const { t } = useI18n();
  const Title = page ? "h1" : "p";
  return <div className="col" style={{ gap: 8 }}><Title className={page ? "h1" : "h3"}>{t("jn.notOpen")}</Title><p>{community.name === "" ? t("jn.notOpenPlain") : t("jn.notOpenSub", { name: community.name })}</p></div>;
}

function What({ pictured, others, next }: { pictured: SpaceLine[]; others: SpaceLine[]; next: OpenEvening | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const evening = next === null ? null : <p>{rich("jn.nextOpen", { title: <b className="b" dir="auto">{next.title}</b>, when: f.when(next.startsAt), zone: place(f.zone) })}</p>;
  return (
    <section>
      <h2 className="of-h">{t("jn.happens")}</h2>
      {pictured.length === 0 ? null : (
        <div className="of-parts">
          {pictured.map((s) => (
            <article key={s.id}>
              <img src={s.picture!} alt="" loading="lazy" />
              <div className="col" style={{ gap: 14 }}>
                <h3 dir="auto">{s.name}</h3>
                {s.about === null ? null : <p dir="auto">{s.about}</p>}
              </div>
            </article>
          ))}
        </div>
      )}
      {others.length === 0 ? null : (
        <ul className="of-more">
          {others.map((s) => <li key={s.id}><h3 className="h3" dir="auto">{s.name}</h3>{s.about === null ? null : <p className="jn-lead mu" dir="auto">{s.about}</p>}</li>)}
        </ul>
      )}
      {evening === null ? null : <div className="jn-lead" style={{ borderTop: "1px solid var(--border-strong)", paddingTop: 14, marginTop: 28 }}>{evening}</div>}
    </section>
  );
}
/** "Berlin" of "Europe/Berlin". */
export const place = (zone: string): string => zone.split("/").at(-1)!.replaceAll("_", " ");

function Owner({ community, team, sells }: { community: Community; team: TeamLine[]; sells: boolean }) {
  const { t } = useI18n();
  const who = team.find((m) => m.picture !== null) ?? null;
  const said = community.about ?? who?.about ?? null;
  if (said === null) return null;
  const name = community.seller.name ?? community.name;
  return (
    <section className={who === null ? undefined : "of-mara"}>
      {who === null ? null : <img src={who.picture!} alt={who.name} loading="lazy" />}
      <div className="col" style={{ gap: 24 }}>
        <p dir="auto" className="of-said">{said.replace(/\n+/g, " ")}</p>
        <p className="mu jn-lead">{t(sells ? "jn.soldBy" : "jn.runBy", { seller: name })}</p>
      </div>
    </section>
  );
}

function Levels({ port, community, shop, team, door, held, page = false }: { port: MemberPort; community: Community; shop: Shop; team: TeamLine[]; door: Door; held: string | null; page?: boolean }) {
  const { t } = useI18n();
  const names = useNames(team);
  const Title = page ? "h1" : "h2";
  const away = shop.levels.length > 0 && (!shop.texts || shop.way === null);
  const tax = t(community.vatRate > 0 ? "jn.withTax" : "jn.noTax");
  return (
    <section id="levels" style={page ? { paddingTop: 0 } : undefined}>
      <Title className="of-h">{shop.levels.length === 0 ? t("jn.onlyFree") : community.freeJoining ? t("jn.pick") : t("jn.pickOnly")}</Title>
      {away || shop.levels.length === 0 ? null : <p className="mu jn-lead" style={{ marginTop: 10, maxWidth: 720 }}>{tax}{door === "ask" ? ` ${t("jn.readsAll", { names: names.or })}` : ""}</p>}
      {away ? <div className="yellow" role="status" style={{ marginTop: 18 }}><p className="b jn-lead">{community.freeJoining && door !== "in" ? t("jn.awayFree") : t("jn.awayLater")}</p><p>{t(shop.texts ? "jn.awaySub" : "jn.noTexts")}</p></div> : null}
      <LevelTitle.Provider value={page ? "h2" : "h3"}><div className="of-levels">
        {community.freeJoining ? <FreeColumn free={shop.free} door={door} held={held !== null} /> : null}
        {columnsOf(shop.levels).map((c, i) => <LevelColumn key={c.key} month={c.month} year={c.year} other={c.other} {...{ port, shop, door, held }} main={i === 0 && door !== "in"} />)}
      </div></LevelTitle.Provider>
    </section>
  );
}
/** Below the page's own headline a level is one step down, wherever the list stands. */
const LevelTitle = createContext<"h2" | "h3">("h3");
function Column({ name, about, price, money, act }: { name: ReactNode; about: ReactNode; price: ReactNode; money: ReactNode; act: ReactNode }) {
  const Name = useContext(LevelTitle);
  return (
    <article className="of-level">
      <Name>{name}</Name>
      <div className="jn-lead">{about}</div>
      <div>{price}</div>
      <div className="col" style={{ gap: 6 }}>{money}</div>
      <div>{act}</div>
    </article>
  );
}
function FreeColumn({ free, door, held }: { free: SpaceLine[]; door: Door; held: boolean }) {
  const { t, locale } = useI18n();
  const names = new Intl.ListFormat(locale, { type: "conjunction" }).format(free.map((s) => apart(locale, s.name)));
  const join = () => {
    want({ levelId: null });
    go("join");
  };
  const act =
    door === "in" ? (held ? null : <Tag tone="pos">{t("jn.youHave")}</Tag>)
    : door === "ask" ? <Btn large wide onClick={join} aria-label={t("jn.askFor", { level: t("jn.free") })}>{t("jn.ask")}</Btn>
    : door === "free" ? <Btn large wide onClick={join}>{t("jn.joinFree")}</Btn>
    : null;
  return <Column name={t("jn.toStart")} about={names === "" ? t("jn.freeAbout") : t("jn.freeOpens", { spaces: names })} price={<span className="of-price">{t("jn.free")}</span>} money={<p>{t("jn.freeTerms")}</p>} act={act} />;
}
function LevelColumn({ shop, month, year, other, door, held, main }: { shop: Shop; month: Level | null; year: Level | null; other: Level | null; door: Door; held: string | null; main: boolean }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const money = useMoney();
  const [byYear, setByYear] = useState(false);
  const l = (byYear ? year : null) ?? month ?? year ?? other!;
  const stop = noOrder(shop, l);
  const take = () => {
    if (door === "in" && held !== null) {
      hand({ what: "change", levelId: l.id });
      go("membership");
      return;
    }
    if (door === "in") return go("pay", l.id);
    want({ levelId: l.id });
    go("join");
  };
  const act =
    held === l.id ? <div className="row wrap"><Tag tone="pos">{t("jn.youHave")}</Tag><Go href={hrefOf("membership")} onGo={() => go("membership")}>{t("nav.membership")}</Go></div>
    : stop !== null ? <p className="s mu" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>{t(stop === "empty" ? "jn.opensNothing" : "jn.cantBuy")}</p>
    : door === "ask" ? <Btn large wide kind={main ? "primary" : "plain"} onClick={take} aria-label={t("jn.askFor", { level: l.name })}>{t("jn.ask")}</Btn>
    : door === "free" || door === "in" ? <Btn large wide kind={main ? "primary" : "plain"} onClick={take}>{t(held === null ? "jn.takeLevel" : "jn.changeTo", { level: l.name })}</Btn>
    : null;
  return (
    <Column
      name={<bdi>{l.name}</bdi>}
      about={l.about === null ? null : <p dir="auto">{l.about}</p>}
      price={<><span className="of-price num">{f.money(l.price)}</span> <span className="jn-lead">{money.a(l.period, l.every)}</span></>}
      money={
        <>
          {month !== null && year !== null ? (
            <div className="seg start" role="group" aria-label={t("jn.howPay")} style={{ marginBottom: 4 }}>
              <button type="button" aria-pressed={!byYear} onClick={() => setByYear(false)}>{t("jn.month")}</button>
              <button type="button" aria-pressed={byYear} onClick={() => setByYear(true)}>{t("jn.year")}</button>
            </div>
          ) : null}
          <p>{l.trialDays > 0 ? t("jn.trialThen", { days: f.count(l.trialDays, "day"), price: money.per(l.price, l.period, l.every) }) : l.endsAfter > 0 ? money.per(l.price, l.period, l.every) : t("jn.until", { price: money.per(l.price, l.period, l.every) })}</p>
          {l.opens.length > 0 ? <p className="s mu">{t("jn.opens", { spaces: list(l.opens.map((s) => s.name)) })}</p> : l.opensAny ? <p className="s mu">{t("jn.opensUnnamed")}</p> : null}
          <p className="s mu">{money.terms(l).join(" ")}</p>
        </>
      }
      act={act}
    />
  );
}

function GoodToKnow({ community, sells, years }: { community: Community; sells: boolean; years: boolean }) {
  const { t, comma, locale } = useI18n();
  const { seller } = community;
  const who = [seller.name ?? community.name, seller.address].filter((x) => x !== null).map((x) => apart(locale, x)).join(comma);
  const items: [string, ReactNode][] = [
    [t(sells ? "jn.whoSells" : "jn.whoRuns"), sells ? <>{t("common.sentence", { words: who })} {t("jn.payElsewhere")}</> : who],
    [t("jn.adults"), t("jn.adultsSub")],
    [t("jn.data", { name: community.name }), t("jn.dataSub")],
    [t("jn.leave"), <>{t(sells ? "jn.leaveSold" : "jn.leaveFree")}{years ? ` ${t("jn.leaveYear")}` : ""}</>],
  ];
  return (
    <section>
      <h2 className="of-h" style={{ fontSize: "clamp(30px, 3vw, 40px)" }}>{t("jn.know")}</h2>
      <dl className="of-know">{items.map(([a, b]) => <div key={a}><dt>{a}</dt><dd className="mu">{b}</dd></div>)}</dl>
    </section>
  );
}
