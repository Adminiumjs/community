/** The pages of one's own: the way to each of them beside the page, or over it on a phone. */
import type { ReactNode } from "react";

import { hrefOf } from "../../../../app/address.ts";
import { Back, Go, Icon, type IconName } from "../../../../components/ui.tsx";
import { isIn, type Me } from "../../../../data/core/community.ts";
import { wasDecided } from "../../../../data/core/decided.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { go, useApp } from "../../../../state/app.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import type { MemberView } from "../../../../surface-nav.ts";
import "../../../visitor/pay/parts/join.css";

interface Item { view: MemberView; rest: string | null; label: MessageKey; icon: IconName; inside: boolean }
const itemsFor = (me: Me | null, decided: boolean): Item[] => {
  const all: Item[] = [
    { view: "replies", rest: null, label: "nav.replies", icon: "bell", inside: true },
    { view: "card", rest: me?.card?.id ?? "", label: "jn.yourCard", icon: "user-round", inside: true },
    { view: "membership", rest: null, label: "nav.membership", icon: "credit-card", inside: false },
    ...(decided ? [{ view: "decisions", rest: null, label: "nav.decisions", icon: "scale", inside: false } as const] : []),
    { view: "account", rest: null, label: "jn.account", icon: "settings", inside: false },
    { view: "members", rest: null, label: "nav.members", icon: "users", inside: true },
    { view: "messages", rest: null, label: "nav.writeToTeam", icon: "mail", inside: false },
  ];
  return all.filter((i) => (isIn(me) || !i.inside) && (i.view !== "card" || i.rest !== ""));
};
/** Read again on each page of theirs: a decision may have come meanwhile. While it is not known, the menu is without it. */
function useDecided(me: Me | null): boolean {
  const port = useApp((s) => s.port);
  const read = useAsync(async () => port !== null && me !== null && wasDecided(port), [port, me?.id]);
  return read.status === "ready" && read.value;
}
export function You({ me, on, inside = false, children, aside }: { me: Me | null; on: MemberView; /** A page below one of the menu's: it brings its own way back. */ inside?: boolean; children: ReactNode; aside?: ReactNode }) {
  const { t } = useI18n();
  const items = itemsFor(me, useDecided(me) || on === "decisions");
  return (
    <div className="you">
      <nav className="you-menu col" style={{ gap: 0 }} aria-label={t("nav.you")}>
        {items.map((i) => <Go key={i.view} href={hrefOf(i.view, i.rest)} onGo={() => go(i.view, i.rest)} className="plain" aria-current={i.view === on ? "page" : undefined}>{t(i.label)}</Go>)}
      </nav>
      <div className="m-main">
        {on === "account" || inside ? null : <div className="only-phone"><Back href={hrefOf("account")} onGo={() => go("account")}>{t("nav.you")}</Back></div>}
        {children}
      </div>
      {aside === undefined ? null : <aside className="m-main">{aside}</aside>}
    </div>
  );
}
/** The same way, as the first thing on a phone: "You" has no address of its own, so it stands on the account's page. */
export function Hub({ me, level }: { me: Me | null; /** Their level's name. */ level: string | null }) {
  const { t } = useI18n();
  const news = useApp((s) => s.news);
  const decided = useDecided(me);
  return (
    <nav className="only-phone" aria-label={t("nav.you")}>
      <ul className="you-hub">
        {itemsFor(me, decided).filter((i) => i.view !== "account").map((i) => (
          <li key={i.view}>
            <Go href={hrefOf(i.view, i.rest)} onGo={() => go(i.view, i.rest)} className="plain">
              <Icon name={i.icon} size={22} />
              <span className="grow">{t(i.label)}</span>
              {i.view === "replies" && news > 0 ? <span className="new">{t("jn.nNew", { n: news })}</span> : null}
              {i.view === "membership" && level !== null ? <span className="mu" style={{ fontWeight: 400 }}>{level}</span> : null}
              <Icon name="chevron-right" />
            </Go>
          </li>
        ))}
      </ul>
    </nav>
  );
}
export const Part = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <section className="col">
    <h2 className="h2">{title}</h2>
    {children}
  </section>
);
