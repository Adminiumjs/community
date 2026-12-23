import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import type { InlineConfig } from "vitest/node";

import { CARD_MESSAGES, DEMO_CARD } from "./src/demo/card.ts";
import { MESSAGES } from "./src/i18n/messages.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";

/*
 * The kit's plugin defines every build flag (one that is unset folds away too, so `src/surface.ts` keeps each side's code
 * out of the other's bundle), proxies `/api` to a local Adminium in development, and writes `surface.json` beside a side's
 * index from the same list the pages route by. A build for the website's demo address gets `demo.json`, what its card offers.
 */
/**
 * The app has no photograph of its own; every one belongs to the sample community. The branch that opens it folds away in a side's
 * build, but its pictures are written before that, so they are taken out here. Should a page ever name one, the build stops.
 */
const noSamplePictures = (): Plugin => {
  let hosted = false;
  return {
    name: "community:no-sample-pictures",
    apply: "build",
    // The same question `src/surface.ts` asks.
    configResolved: ({ env }) => void (hosted = Boolean(env["VITE_ADMINIUM_SURFACE_SIDE"] || (env["VITE_ADMINIUM_API_BASE_URL"] && env["VITE_ADMINIUM_PUBLISHABLE_KEY"]))),
    generateBundle(_, bundle) {
      if (!hosted) return;
      const pictures = Object.keys(bundle).filter((file) => /\.jpe?g$/.test(file));
      for (const file of pictures) delete bundle[file];
      for (const left of Object.values(bundle)) {
        const text = left.type === "chunk" ? left.code : typeof left.source === "string" ? left.source : "";
        const named = pictures.find((file) => text.includes(file.split("/").at(-1)!));
        if (named !== undefined) this.error(`${left.fileName} names ${named}, a picture of the sample community`);
      }
    },
  };
};
const config: UserConfig & { test: InlineConfig } = {
  plugins: [react(), noSamplePictures(), adminiumApp({ emit: { surface: { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: MESSAGES }, demo: { ...DEMO_CARD, messages: CARD_MESSAGES } } })],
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
