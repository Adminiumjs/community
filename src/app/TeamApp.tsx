/** The team's side: the frame and the screen on show. A screen somebody has no right to opens their first one instead. */
import { Suspense, useEffect, type ComponentType } from "react";

import { Loading, Nothing } from "../components/States.tsx";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { piece } from "../lib/pieces.tsx";
import { Frame, Page } from "../staff/Frame.tsx";
import { mayOpen, TEAM_MENU } from "../staff/nav.ts";
import { goTeam, team, useTeam } from "../staff/state.ts";
import type { StaffView } from "../surface-nav.ts";
import { Caught } from "./Caught.tsx";
import { TEAM as JOIN } from "./routes/join.ts";
import { TEAM as ORDER } from "./routes/order.ts";
import { TEAM as PEOPLE } from "./routes/people.ts";
import { TEAM as RUN } from "./routes/run.ts";
import { TEAM as TALK } from "./routes/talk.ts";
import type { TeamRoutes, TeamScreenProps } from "./screens.ts";

export const TEAM_ROUTES: TeamRoutes = { ...JOIN, ...TALK, ...RUN, ...PEOPLE, ...ORDER };
const SCREENS = Object.fromEntries(Object.entries(TEAM_ROUTES).map(([view, load]) => [view, piece(load)])) as Partial<Record<StaffView, ComponentType<TeamScreenProps>>>;

export function TeamApp() {
  const { t } = useI18n();
  const { port, view, rest, lost, toast } = useTeam((s) => s);
  const me = port?.me() ?? null;
  const allowed = me !== null && mayOpen(me, view);
  const first = me === null ? undefined : TEAM_MENU.find((i) => mayOpen(me, i.view))?.view;
  useEffect(() => {
    if (!allowed && first !== undefined && first !== view) goTeam(first);
  }, [allowed, first, view]);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => team.set({ toast: null }), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  if (port === null || me === null) return null;
  const Screen = allowed ? SCREENS[view] : undefined;
  return (
    <FormatProvider zone={port.zone()} currency={port.currency()}>
      <Frame me={me}>
        {lost ? (
          <Page title={t("state.notFound")}>
            <Nothing title={t("state.notFoundSub")} />
          </Page>
        ) : Screen !== undefined ? (
          <Caught at={`${view}/${rest ?? ""}`} page={(said) => <Page title={t("app.name")}>{said}</Page>}>
            <Suspense fallback={<Loading />}>
              <Screen port={port} rest={rest} />
            </Suspense>
          </Caught>
        ) : (
          <Page title={t("app.name")}>
            <Nothing title={t("team.noRole")}>{t("team.noRoleSub")}</Nothing>
          </Page>
        )}
        <div role="status" aria-live="polite">{toast !== null ? <div className="toast">{toast}</div> : null}</div>
      </Frame>
    </FormatProvider>
  );
}
