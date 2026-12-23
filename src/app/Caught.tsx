/** The app's words for a screen that did not come, or failed: for a member, and for whoever works here. */
import { useState, type ReactNode } from "react";

import { Loading, Note, Offline } from "../components/States.tsx";
import { Btn } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { Pieces, type Fault } from "../lib/pieces.tsx";

function Unloaded({ fault, again, busy }: { fault: Fault; again: () => void; busy: boolean }) {
  const { t } = useI18n();
  if (fault === "offline") return <Offline onRetry={again} />;
  return (
    <Note tone="danger" icon="triangle-alert" title={t(`state.${fault}`)} alert action={<Btn icon="refresh-cw" busy={busy} onClick={again}>{t("state.loadAgain")}</Btn>}>
      {t("state.unloadedSub")}
    </Note>
  );
}
/** Around the screen on show. `at`: which one it is. `page`: the page the words stand on. */
export const Caught = ({ at, page, children }: { at: string; page: (said: ReactNode) => ReactNode; children: ReactNode }) => (
  <Pieces at={at} wait={<Loading />} say={(fault, again, busy) => page(<Unloaded fault={fault} again={again} busy={busy} />)}>{children}</Pieces>
);
/** Around a piece within a page. Something may stand typed on that page, so it is never loaded anew by itself: whoever types says when. */
export function CaughtHere({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [stale, setStale] = useState(false);
  if (stale)
    return (
      <Note tone="warn" icon="refresh-cw" title={t("state.updated")} alert action={<Btn icon="refresh-cw" onClick={() => window.location.reload()}>{t("state.loadPage")}</Btn>}>
        {t("state.updatedSub")}
      </Note>
    );
  return <Pieces at="" anew={() => setStale(true)} wait={<Loading />} say={(fault, again, busy) => <Unloaded fault={fault} again={again} busy={busy} />}>{children}</Pieces>;
}
