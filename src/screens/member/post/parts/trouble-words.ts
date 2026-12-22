/** A trouble in the page's words. */
import { useCallback } from "react";

import type { Trouble } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";

export function useTrouble(): (trouble: Trouble) => string {
  const { t } = useI18n();
  const f = useFormat();
  return useCallback(
    (trouble) => {
      switch (trouble.kind) {
        case "offline": return t("tk.offline");
        case "limit": return t("tk.limit", { time: f.time(new Date(trouble.until + 59_000).toISOString()) });
        case "signin": return t("tk.signin");
        case "shut": return t("tk.shut");
        case "gone": return t("tk.gone");
        case "other": return t("tk.other");
      }
    },
    [t, f],
  );
}
