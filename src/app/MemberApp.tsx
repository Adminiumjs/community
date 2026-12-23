/** The members' side: the frame, the screen on show, the toast. Each screen is a chunk of its own, named in `routes/`. */
import { Suspense, useEffect, type ComponentType, type CSSProperties } from "react";

import { Shell } from "../components/Shell.tsx";
import { Loading, Nothing, Offline } from "../components/States.tsx";
import { Btn } from "../components/ui.tsx";
import { isIn, type Me } from "../data/core/community.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { heldAccent } from "../lib/accent.ts";
import { piece } from "../lib/pieces.tsx";
import { app, go, refresh, signInThen, useApp } from "../state/app.ts";
import { useStay } from "../state/useStay.ts";
import { useStillIn } from "../state/useStillIn.ts";
import type { MemberView } from "../surface-nav.ts";
import { Caught } from "./Caught.tsx";
import { MEMBER as JOIN } from "./routes/join.ts";
import { MEMBER as ORDER } from "./routes/order.ts";
import { MEMBER as PEOPLE } from "./routes/people.ts";
import { MEMBER as RUN } from "./routes/run.ts";
import { MEMBER as TALK } from "./routes/talk.ts";
import type { MemberRoutes, MemberScreenProps, MemberSlot } from "./screens.ts";
import SignIn from "./SignIn.tsx";

export const ROUTES: MemberRoutes = { ...JOIN, ...TALK, ...RUN, ...PEOPLE, ...ORDER };
const SCREENS = Object.fromEntries(Object.entries(ROUTES).map(([slot, load]) => [slot, piece(load)])) as Partial<Record<MemberSlot, ComponentType<MemberScreenProps>>>;

/** Open to everybody. */
export const OPEN: ReadonlySet<MemberView> = new Set(["levels", "join", "signin", "cancel", "withdraw", "legal", "houserules", "report"]);
/** Open to whoever has an account: their contract, their data, what was decided about them. Being let in is not asked. */
export const OWN: ReadonlySet<MemberView> = new Set(["pay", "membership", "notices", "account", "decisions", "messages", "message"]);

/**
 * What stands at an address for this person. Everything else is inside: a visitor signs in first, and somebody who is not in
 * reads how it stands. Adminium keeps all of it shut anyway; this only says so instead of showing an empty page.
 */
export function slotFor(view: MemberView, me: Me | null): MemberSlot | "sign-in-first" {
  if (OPEN.has(view)) return view;
  if (me === null) return view === "home" ? "offer" : "sign-in-first";
  if (OWN.has(view) || isIn(me)) return view;
  return "standing";
}

function NotFound() {
  const { t } = useI18n();
  return (
    <>
      <h1 className="h1">{t("state.notFound")}</h1>
      <Nothing title={t("state.notFoundSub")} action={<Btn onClick={() => go("home")}>{t("nav.home")}</Btn>} />
    </>
  );
}

export function MemberApp() {
  const { t, locale, dir } = useI18n();
  const { port, community, me, spaces, view, rest, lost, offline, theme, toast } = useApp((s) => s);
  const slot = slotFor(view, me);
  const ready = community !== null && !offline;
  useStay(port, me !== null);
  useStillIn(port, me !== null);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => app.set({ toast: null }), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (community !== null) document.title = community.name === "" ? t("app.name") : community.name;
  }, [community, t]);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  useEffect(() => {
    if (ready && !lost && slot === "sign-in-first") signInThen(view, rest);
  }, [ready, lost, slot, view, rest]);
  if (port === null) return null;
  const accent = theme === "light" ? heldAccent(community?.accent ?? null) : null;
  const Screen = slot === "sign-in-first" ? undefined : slot === "signin" ? SignIn : SCREENS[slot];
  return (
    <div className="com" data-side="member" data-theme={theme} data-look={community?.look ?? "sketchbook"} dir={dir} lang={locale} style={accent === null ? undefined : ({ "--accent": accent } as CSSProperties)}>
      <FormatProvider zone={port.zone} currency={community?.currency ?? port.currency}>
        <Shell>
          {offline ? (
            <>
              <h1 className="vh">{t("state.offline")}</h1>
              <Offline onRetry={() => void refresh()} />
            </>
          ) : community !== null && lost ? (
            <NotFound />
          ) : community === null || slot === "sign-in-first" ? (
            <Loading />
          ) : Screen === undefined ? (
            <NotFound />
          ) : (
            <Caught at={`${view}/${rest ?? ""}`} page={(said) => <><h1 className="vh">{community.name}</h1>{said}</>}>
              <Suspense fallback={<Loading />}>
                <Screen port={port} community={community} me={me} spaces={spaces} rest={rest} />
              </Suspense>
            </Caught>
          )}
        </Shell>
        <div role="status" aria-live="polite">{toast !== null ? <div className="toast">{toast}</div> : null}</div>
      </FormatProvider>
    </div>
  );
}
