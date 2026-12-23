import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import type { InlineConfig } from "vitest/node";

import { CARD_MESSAGES, DEMO_CARD } from "./src/demo/card.ts";
import { SURFACE_MESSAGES } from "./src/i18n/messages.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";

/*
 * The kit's plugin defines every build flag (one that is unset folds away too, so `src/surface.ts` keeps each side's code
 * out of the other's bundle), proxies `/api` to a local Adminium in development, and writes `surface.json` beside a side's
 * index from the same list the pages route by. A build for the website's demo address gets `demo.json`, what its card offers.
 */
/**
 * What a side's build must not carry. The other side's screens: whoever names one in a shared file gets a file of it in both
 * builds, though no page there opens it. And the sample community: the app has no photograph of its own, every one is the sample's. The
 * branch that opens it folds away, but its pictures are written before that, so they are taken out here. Should a page ever name
 * one, the build stops.
 */
const oneSideAlone = (): Plugin => {
  let hosted = false;
  let members = false;
  return {
    name: "community:one-side-alone",
    apply: "build",
    // The same question `src/surface.ts` asks.
    configResolved({ env }) {
      hosted = Boolean(env["VITE_ADMINIUM_SURFACE_SIDE"] || (env["VITE_ADMINIUM_API_BASE_URL"] && env["VITE_ADMINIUM_PUBLISHABLE_KEY"]));
      members = hosted && env["VITE_ADMINIUM_SURFACE_SIDE"] !== "staff";
    },
    generateBundle(_, bundle) {
      if (!hosted) return;
      const pictures = Object.keys(bundle).filter((file) => /\.jpe?g$/.test(file));
      for (const file of pictures) delete bundle[file];
      for (const left of Object.values(bundle)) {
        const foreign = left.type !== "chunk" ? undefined : left.moduleIds.find((id) => (members ? /\/src\/(screens\/staff|staff|dev|demo|data\/sample)\// : /\/src\/(dev|demo|data\/sample)\//).test(id));
        if (foreign !== undefined) this.error(`${left.fileName} carries ${foreign}, which is not this side's`);
        const text = left.type === "chunk" ? left.code : typeof left.source === "string" ? left.source : "";
        const named = pictures.find((file) => text.includes(file.split("/").at(-1)!));
        if (named !== undefined) this.error(`${left.fileName} names ${named}, a picture of the sample community`);
      }
    },
  };
};
const config: UserConfig & { test: InlineConfig } = {
  plugins: [react(), oneSideAlone(), adminiumApp({ emit: { surface: { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: SURFACE_MESSAGES }, demo: { ...DEMO_CARD, messages: CARD_MESSAGES } } })],
  // No test asks anybody outside for a page: a film's player stays empty, and says so in the log.
  test: { testTimeout: 30_000, environmentOptions: { happyDOM: { settings: { disableIframePageLoading: true } } } },
  build: {
    rollupOptions: {
      // React and the icons change rarely: two files a browser keeps between releases.
      output: { manualChunks: { react: ["react", "react-dom", "react-dom/client"], icons: ["lucide-react"] } },
    },
  },
};

export default defineConfig(config);
