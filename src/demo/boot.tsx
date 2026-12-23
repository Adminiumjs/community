/**
 * The demo build's page: the app's own screens over one made-up community held in this page, with no server anywhere. A bar
 * above them says whose eyes it is seen through and leads to its stories. On the website the card beside the frame does the
 * same from outside (`bridge.ts`).
 *
 * Demo build only.
 */
import "./demo.css";

import { Suspense, useEffect } from "react";

import { setBase } from "../app/address.ts";
import { MemberApp } from "../app/MemberApp.tsx";
import { Loading } from "../components/States.tsx";
import { useI18n } from "../i18n/index.tsx";
import { languageStore } from "../i18n/locale.ts";
import { Caught } from "../app/Caught.tsx";
import { piece } from "../lib/pieces.tsx";
import { tell } from "../staff/state.ts";
import { app, say } from "../state/app.ts";
import { Bar, Own, Sheets, Strip } from "./Bar.tsx";
import { attachBridge } from "./bridge.ts";
import { setTheme, stage, startOver, tellStory, useStage } from "./stage.ts";
import { demoWord } from "./words.ts";

/** The team's side comes when somebody first looks through the team's eyes. */
const TeamApp = piece<object>(() => import("../app/TeamApp.tsx").then((m) => ({ default: m.TeamApp })));

export function DemoRoot() {
  const { dir } = useI18n();
  const { eyes, turn } = useStage((s) => s);
  const theme = app.get().theme;
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme, turn]);
  return (
    <div className="demo" dir={dir}>
      <Own className="dm-top"><Bar /></Own>
      <Own className="dm-under"><Strip /></Own>
      {eyes.side === "team" ? <Caught at="team" page={(said) => <Own className="dm-page">{said}</Own>}><Suspense fallback={<Own className="dm-page"><Loading /></Own>}><TeamApp key={turn} /></Suspense></Caught> : <MemberApp key={turn} />}
      <Own className="dm-over"><Sheets /></Own>
    </div>
  );
}

/** Nothing leaves the page: a link no screen took care of (an address, another site's) is not followed, and says so. */
export function keepLinksHere(): void {
  window.addEventListener("click", (event) => {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (link === null || link === undefined || event.defaultPrevented || link.hasAttribute("download") || link.getAttribute("href")!.startsWith("#")) return;
    event.preventDefault();
    const word = demoWord(languageStore.get().language, "demo.staysHere");
    if (stage.get().eyes.side === "team") tell(word);
    else say(word);
  });
}

/** `?story=event&side=2` opens a story, seen from its second side; `?day=2027-05-03` plays another day. */
export async function startDemo(theme: "light" | "dark"): Promise<void> {
  const ask = new URLSearchParams(location.search);
  setBase(import.meta.env.BASE_URL);
  keepLinksHere();
  setTheme(theme);
  await startOver(ask.get("day") ?? undefined);
  const story = ask.get("story");
  if (story !== null) await tellStory(story, ask.get("side") === "2" ? 1 : 0);
  attachBridge();
}
