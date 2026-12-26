/**
 * The start: one side a build (`surface.ts`), each behind its own import inside a branch that folds when the app is built, so
 * a page carries its side alone and the sample community is in the sample build only.
 */
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { attachUrlSync } from "@adminiumjs/app-kit/url";
import { connectToHost } from "@adminiumjs/app-kit/embed";
import { linkFromFragment } from "@adminiumjs/public-client";

import "./styles/look.css";
import "./skin/looks.css";

import type { MemberPort } from "./data/core/port.ts";
import { LanguageRoot } from "./i18n/index.tsx";
import { browserLanguages, keptLanguage, pickLanguage, setLanguage } from "./i18n/locale.ts";
import { showStartupFailure } from "./startupFailure.ts";
import { CONNECTED, DEMO, HOSTED, SAMPLE, SURFACE_SIDE } from "./surface.ts";
import { APP_KEY, type StaffView } from "./surface-nav.ts";

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root: check index.html");
const mount: HTMLElement = container;
const render = (node: ReactElement) =>
  createRoot(mount).render(
    <StrictMode>
      <LanguageRoot>{node}</LanguageRoot>
    </StrictMode>,
  );
const dark = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

/** Adminium's address and key, asked at this page's own mount; null after saying why there is none. */
async function liveMember(): Promise<MemberPort | null> {
  const { memberConfig } = await import("./publicConfig.ts");
  const config = await memberConfig();
  if (config === null || config === "closed") {
    await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
    showStartupFailure(mount, config === null ? "startup.noConfig" : "startup.closed");
    return null;
  }
  const [{ createPublicClient }, { rawCalls }, { livePort }, { keptSession }, { staysIn }, { lapse }] = await Promise.all([import("@adminiumjs/public-client"), import("./data/core/raw.ts"), import("./data/core/live.ts"), import("./data/core/kept-session.ts"), import("./data/core/stays-in.ts"), import("./state/app.ts")]);
  // Somebody who manages the community's payments and walks its checkout in test mode: known by their own sign-in and this token.
  const rehearsal = (config as { rehearsal?: { csrfToken?: string } }).rehearsal?.csrfToken;
  const client = createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: { claim: true }, ...keptSession(config.publishableKey), ...(rehearsal === undefined ? {} : { csrfToken: rehearsal }) });
  if (client === null) {
    showStartupFailure(mount, "startup.noConfig");
    return null;
  }
  const served = await client.config();
  // Whoever chose to stay signed in on this device is, before the first screen asks who is here.
  await client.resume().catch(() => false);
  const held = staysIn(client, rawCalls({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, client }), lapse);
  return livePort(held.client, held.raw, served, { zone: served.timezone, currency: served.currency ?? "EUR", offsetMs: served.now === undefined ? 0 : Date.parse(served.now) - Date.now(), baseUrl: config.baseUrl });
}

async function bootMember(): Promise<void> {
  let port: MemberPort | null;
  if (SAMPLE) port = (await import("./dev/open-sample.ts")).openSampleMember(new URLSearchParams(location.search));
  else port = await liveMember();
  if (port === null) return;
  const [{ app, go, refresh }, { leadsNowhere, MEMBER_NAV, MEMBER_PARAMS, setBase }, { MemberApp }] = await Promise.all([import("./state/app.ts"), import("./app/address.ts"), import("./app/MemberApp.tsx")]);
  // A sign-in link carries its token after the `#`: taken before the address is kept in step, and wiped from it at once.
  const link = linkFromFragment(location.hash);
  if (link !== null) history.replaceState(null, "", `${location.pathname}${location.search}`);
  app.set({ port, theme: dark() ? "dark" : "light", link: link?.token ?? null });
  let bridge: { navigated: (path: string) => void } | null = null;
  const opened = location.pathname;
  const sync = attachUrlSync({
    nav: MEMBER_NAV, params: MEMBER_PARAMS, side: "customer", bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => go(view, rest ?? null), current: () => app.get().view, currentRest: () => app.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  setBase(sync.base);
  bridge = await connectToHost(APP_KEY, "customer", sync.path(), { onTheme: (theme) => app.set({ theme }), onPath: (path) => sync.applyPath(path) });
  app.set({ lost: leadsNowhere("customer", opened, sync.base) });
  // An address that leads nowhere stays as it was typed until they go on.
  app.subscribe(() => void (app.get().lost || sync.reflect()));
  await refresh();
  await setLanguage(pickLanguage(keptLanguage(), app.get().me?.language, ...browserLanguages()));
  if (SAMPLE && new URLSearchParams(location.search).has("parts")) {
    const { Parts } = await import("./dev/Parts.tsx");
    render(<Parts />);
    return;
  }
  render(<MemberApp />);
}

async function bootTeam(): Promise<void> {
  const [{ team, goTeam }, { leadsNowhere, TEAM_NAV, TEAM_PARAMS, setBase }, { TeamApp }] = await Promise.all([import("./staff/state.ts"), import("./app/address.ts"), import("./app/TeamApp.tsx")]);
  let theme: "light" | "dark" = dark() ? "dark" : "light";
  if (SAMPLE) {
    team.set({ port: (await import("./dev/open-sample.ts")).openSampleTeam(new URLSearchParams(location.search)) });
    await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  } else {
    const [{ loadStaffConfig }, { liveTeam }] = await Promise.all([import("@adminiumjs/app-kit/staff"), import("./staff/live.ts")]);
    const load = () => loadStaffConfig({ hosted: HOSTED, base: import.meta.env.BASE_URL, pathname: location.pathname });
    const config = await load();
    if (config === null) {
      showStartupFailure(mount, "startup.noConfig");
      return;
    }
    if (config.theme === "dark" || config.theme === "light") theme = config.theme;
    team.set({ port: liveTeam(config, async () => (await load())?.csrfToken ?? null) });
    await setLanguage(pickLanguage(config.locale, keptLanguage(), ...browserLanguages()));
  }
  team.set({ theme });
  let bridge: { navigated: (path: string) => void; embedded: boolean } | null = null;
  const opened = location.pathname;
  const sync = attachUrlSync<StaffView>({
    nav: TEAM_NAV, params: TEAM_PARAMS, side: "staff", bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => goTeam(view, rest ?? null), current: () => team.get().view, currentRest: () => team.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  setBase(sync.base);
  bridge = await connectToHost(APP_KEY, "staff", sync.path(), { onTheme: (next) => team.set({ theme: next }), onPath: (path) => sync.applyPath(path) });
  team.set({ embedded: bridge.embedded });
  team.set({ lost: leadsNowhere("staff", opened, sync.base) });
  team.subscribe(() => void (team.get().lost || sync.reflect()));
  await (await import("./staff/enter.ts")).enter(team.get().port!);
  render(<TeamApp />);
}

/** The demo of the website: both sides over one made-up community, with a bar of its own. */
async function bootDemo(): Promise<void> {
  const { startDemo, DemoRoot } = await import("./demo/boot.tsx");
  await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  await startDemo(dark() ? "dark" : "light");
  render(<DemoRoot />);
}

const failed = async (error: unknown) => {
  console.error(error);
  const code = typeof (error as { code?: unknown } | null)?.code === "string" ? (error as { code: string }).code : null;
  // Said in the visitor's language, also when it stopped before the page had chosen one.
  await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  // Public pages switched off in Adminium are no fault of this page: it is closed.
  if (code === "PUBLIC_API_DISABLED") showStartupFailure(mount, "startup.closed");
  else showStartupFailure(mount, "startup.title", code);
};
// The sample build holds both sides: `?side=team` opens the team's.
if (DEMO) void bootDemo().catch(failed);
else if (SURFACE_SIDE === "staff") void bootTeam().catch(failed);
else if (SAMPLE && new URLSearchParams(location.search).get("side") === "team") void bootTeam().catch(failed);
else if (HOSTED || CONNECTED || SAMPLE) void bootMember().catch(failed);
