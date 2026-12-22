/** Somebody of the team comes in: the community's row for the frame, and what the owner's first visit sets up. */
import { firstRun } from "../data/core/first-run.ts";
import { translator } from "../i18n/index.tsx";
import { languageStore } from "../i18n/locale.ts";
import type { TeamPort } from "./port.ts";
import { team } from "./state.ts";

/** Without them the frame stands and says less. */
export async function enter(port: TeamPort): Promise<void> {
  if (port.me().role === null || port.me().secondFactorNeeded) return;
  const t = translator(languageStore.get().language);
  await firstRun(port, { hello: t("first.hello"), helloAbout: t("first.helloAbout"), talk: t("first.talk"), talkAbout: t("first.talkAbout"), news: t("first.news"), newsAbout: t("first.newsAbout"), members: t("first.members") })
    .then((settings) => team.set({ settings }))
    .catch(() => undefined);
}
