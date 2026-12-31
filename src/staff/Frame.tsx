/** The team's frame: eight words in one line, and `Page`, the head of every screen. Framed by Adminium, its sidebar is the menu. */
import { useEffect, useRef, type ReactNode } from "react";

import { teamHref } from "../app/address.ts";
import { Brand } from "../components/Shell.tsx";
import { Note } from "../components/States.tsx";
import { Avatar, Btn, Go } from "../components/ui.tsx";
import { filesOf, idOf, str } from "../data/core/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { mayOpen, TEAM_MENU, underOf } from "./nav.ts";
import type { TeamMe } from "./port.ts";
import { useAsync } from "../state/useAsync.ts";
import { goTeam, team, useTeam } from "./state.ts";
import { TwoCurrencies } from "./TwoCurrencies.tsx";
import { useTeamFile } from "./useTeamFile.ts";

export function Frame({ me, children }: { me: TeamMe; children: ReactNode }) {
  const { t, locale, dir } = useI18n();
  const { port, settings, view, embedded, theme, menuOpen, version } = useTeam((s) => s);
  const name = str(settings?.["name"]) ?? t("app.name");
  const logo = useTeamFile(port, embedded ? null : (filesOf(settings?.["logo"])[0]?.id ?? null));
  // Adminium's own head stands above a framed page, and somebody without a role has no card to read.
  const own = useAsync(async () => (port === null || embedded || me.role === null || me.secondFactorNeeded ? undefined : (await port.rows("team")).find((r) => idOf(r["user_id"]) === me.id)), [port, me.id, embedded, version]);
  const face = useTeamFile(port, own.status === "ready" ? (filesOf(own.value?.["picture"])[0]?.id ?? null) : null);
  return (
    <div className="com" data-side="team" data-role={me.role ?? undefined} data-theme={theme} data-embedded={embedded} dir={dir} lang={locale}>
      <a className="vh" href="#main">{t("common.skip")}</a>
      {embedded ? null : (
        <header className="top">
          <div className="wide top-row">
            <Brand name={name} logo={logo} href={teamHref("today")} onGo={() => goTeam("today")} />
            <span className="grow only-phone" />
            <Btn kind="quiet" icon={menuOpen ? "x" : "menu"} className="menu-btn" aria-expanded={menuOpen} aria-controls="team-menu" onClick={() => team.set({ menuOpen: !menuOpen })}>{t(menuOpen ? "common.close" : "common.menu")}</Btn>
            <nav className="menu" id="team-menu" aria-label={t("common.menu")} data-open={menuOpen}>
              {TEAM_MENU.filter((i) => mayOpen(me, i.view)).map((i) => (
                <Go key={i.view} href={teamHref(i.view)} onGo={() => goTeam(i.view)} className="plain" aria-current={i.view === underOf(view) ? "page" : undefined}><span>{t(i.label)}</span></Go>
              ))}
            </nav>
            <span className="grow not-phone" />
            <span className="not-phone" title={me.name}><Avatar name={me.name === "" ? me.email : me.name} picture={face} size={40} /></span>
          </div>
        </header>
      )}
      {me.secondFactorNeeded ? (
        <div className="wide" style={{ paddingTop: 16 }}>
          <Note tone="warn" icon="shield-check" alert action={<a className="btn" href="/account/security" target="_top">{t("team.secondFactorDo")}</a>}>{t("team.secondFactor")}</Note>
        </div>
      ) : null}
      <TwoCurrencies />
      {children}
    </div>
  );
}

/** The page somebody lands on takes no focus; the ones they go on to do, where the button they pressed is gone. */
let landed: string | null = null;
export function Page({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { view, rest } = useTeam((s) => s);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const here = `${view}/${rest ?? ""}`;
    if (landed !== null && landed !== here && document.activeElement === document.body) head.current?.focus();
    landed = here;
  }, [view, rest]);
  return (
    <main id="main" className="wide t-main" tabIndex={-1}>
      <div className="row wrap between">
        <div className="col" style={{ gap: 8 }}>
          <h1 className="h1" ref={head} tabIndex={-1}>{title}</h1>
          {sub !== undefined ? <p className="mu">{sub}</p> : null}
        </div>
        {actions !== undefined ? <div className="row wrap">{actions}</div> : null}
      </div>
      {children}
    </main>
  );
}
