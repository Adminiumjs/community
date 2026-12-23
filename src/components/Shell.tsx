/** The members' frame: the head, the spaces beside the page, the bar at the foot of a phone, the legal links under everything. */
import type { ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import { SEARCH } from "../app/features.ts";
import { isIn } from "../data/core/community.ts";
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, useLanguage, type Language } from "../i18n/locale.ts";
import { go, useApp } from "../state/app.ts";
import type { MemberView } from "../surface-nav.ts";
import type { IconName } from "./icons.ts";
import { OwnPicture } from "./people.tsx";
import { SpaceList, useKeepsOrder } from "./SpaceList.tsx";
import { Go, Icon, IconBtn, initialsOf } from "./ui.tsx";

const MENU: { view: MemberView; label: MessageKey; icon: IconName; phone?: true }[] = [
  { view: "home", label: "nav.home", icon: "house" },
  { view: "spaces", label: "nav.spaces", icon: "messages-square", phone: true },
  { view: "events", label: "nav.events", icon: "calendar-days" },
  { view: "library", label: "nav.library", icon: "library" },
  { view: "account", label: "nav.you", icon: "user-round", phone: true },
];
/** The menu item a screen reached from another one stands under. */
const UNDER: Partial<Record<MemberView, MemberView>> = { space: "spaces", post: "spaces", write: "spaces", event: "events", item: "library", membership: "account", notices: "account", decisions: "account", messages: "account", message: "account", cancel: "account" };
/** Pages with the spaces beside them; every other one has its width to itself. */
const BESIDE: ReadonlySet<MemberView> = new Set(["home", "space", "post", "write", "replies", "search", "reported"]);

export function Brand({ name, logo, onGo, href }: { name: string; logo: string | null; onGo: () => void; href: string }) {
  // Before the community is known there is no name to draw, and nothing to press.
  if (name === "") return <span className="brand" />;
  return (
    <Go href={href} onGo={onGo} className="plain brand">
      {logo === null ? <span className="av" aria-hidden="true" style={{ fontSize: 15 }}>{initialsOf(name)}</span> : <img src={logo} alt="" />}
      <bdi>{name}</bdi>
    </Go>
  );
}
export function LanguagePicker() {
  const { t } = useI18n();
  const language = useLanguage();
  return (
    <label className="row s" style={{ gap: 8 }}>
      <Icon name="globe" size={18} />
      <span className="vh">{t("common.language")}</span>
      <select className="in" style={{ width: "auto", minHeight: 44, paddingBlock: 6 }} value={language} onChange={(e) => void setLanguage(e.target.value as Language, true)}>
        {LANGUAGES.map((l) => <option key={l} value={l}>{NATIVE[l]}</option>)}
      </select>
    </label>
  );
}
/** Always there, on every page, signed in or not: who it is, the law's pages, leaving a contract, reporting something. */
function Foot() {
  const { t } = useI18n();
  const texts = useApp((s) => s.legal.texts);
  const links: { view: MemberView; rest?: string; label: MessageKey }[] = [
    { view: "legal", rest: "notice", label: "legal.notice" }, { view: "legal", rest: "privacy", label: "legal.privacy" },
    ...(texts.terms === undefined ? [] : [{ view: "legal" as const, rest: "terms", label: "legal.terms" as const }]),
    ...(texts.accessibility === undefined ? [] : [{ view: "legal" as const, rest: "accessibility", label: "legal.accessibility" as const }]),
    { view: "houserules", label: "legal.houseRules" }, { view: "cancel", label: "legal.cancel" }, { view: "withdraw", label: "legal.withdraw" }, { view: "report", label: "legal.report" },
  ];
  return (
    <footer className="foot">
      <div className="wide row wrap between">
        <ul>
          {links.map((l) => (
            <li key={l.label}><Go href={hrefOf(l.view, l.rest ?? null)} onGo={() => go(l.view, l.rest ?? null)}>{t(l.label)}</Go></li>
          ))}
        </ul>
        <LanguagePicker />
      </div>
    </footer>
  );
}


export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { port, community, me, spaces, view, rest, news, fresh } = useApp((s) => s);
  const keeps = useKeepsOrder(port, me);
  const inside = isIn(me);
  const at = UNDER[view] ?? view;
  const beside = inside && BESIDE.has(view);
  const item = (m: (typeof MENU)[number], phone: boolean) => (
    <Go key={m.view} href={hrefOf(m.view)} onGo={() => go(m.view)} className="plain" aria-current={at === m.view ? "page" : undefined}>
      {phone ? <><span><Icon name={m.icon} size={21} /></span>{t(m.label)}</> : <span>{t(m.label)}</span>}
    </Go>
  );
  const main = <main id="main" className="m-main" tabIndex={-1}>{children}</main>;
  return (
    <>
      <a className="vh" href="#main">{t("common.skip")}</a>
      <header className="top">
        <div className="wide top-row">
          <Brand name={community?.name ?? ""} logo={community?.logo ?? null} href={hrefOf("home")} onGo={() => go("home")} />
          {inside ? <nav className="menu" aria-label={t("common.menu")}>{MENU.filter((m) => m.phone === undefined).map((m) => item(m, false))}</nav> : null}
          <span className="grow" />
          {inside ? (
            <>
              {SEARCH ? <IconBtn icon="search" label={t("nav.search")} onClick={() => go("search")} /> : null}
              <IconBtn icon="bell" count={news} label={news > 0 ? t("nav.newForYou", { n: news }) : t("nav.replies")} onClick={() => go("replies")} />
            </>
          ) : null}
          {me === null ? (
            <Go href={hrefOf("signin")} onGo={() => go("signin")} className="btn">{t("nav.signIn")}</Go>
          ) : (
            <Go href={hrefOf("account")} onGo={() => go("account")} className={inside ? "plain not-phone" : "plain"} aria-label={t("nav.you")}>{port === null ? null : <OwnPicture port={port} me={me} size={40} />}</Go>
          )}
        </div>
      </header>
      {beside ? (
        <div className="wide three no-right">
          <nav className="col" aria-label={t("nav.spaces")}>
            <h2 className="lab">{t("nav.spaces")}</h2>
            <SpaceList spaces={spaces} active={view === "space" ? rest : null} fresh={fresh} />
            {keeps ? <Go href={hrefOf("reported")} onGo={() => go("reported")} className="s mu" aria-current={view === "reported" ? "page" : undefined}>{t("nav.reported")}</Go> : null}
            <Go href={hrefOf("members")} onGo={() => go("members")} className="s mu">{t("nav.members")}</Go>
            <Go href={hrefOf("messages")} onGo={() => go("messages")} className="s mu">{t("nav.writeToTeam")}</Go>
          </nav>
          {main}
        </div>
      ) : (
        <div className="wide plain-page">{main}</div>
      )}
      <Foot />
      {inside ? <nav className="bar" aria-label={t("common.menu")}>{MENU.map((m) => item(m, true))}</nav> : null}
    </>
  );
}
/** A page and its quiet column: beside it on a wide screen, under it on a phone. */
export const WithAside = ({ children, aside }: { children: ReactNode; aside: ReactNode }) => (
  <div className="with-aside">
    <div className="m-main">{children}</div>
    <aside className="m-main">{aside}</aside>
  </div>
);
