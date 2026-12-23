/** The honest states, drawn once: what is the matter, and what to do about it. */
import type { ReactNode } from "react";

import { tooFast } from "../data/core/pace.ts";
import { useI18n } from "../i18n/index.tsx";
import type { IconName } from "./icons.ts";
import { Btn, Icon, type Tone } from "./ui.tsx";

/** A few lines set apart. `alert` is read out at once. */
export function Note({ tone, icon = "info", title, children, action, alert = false }: { tone?: Exclude<Tone, "info">; icon?: IconName; title?: ReactNode; children?: ReactNode; action?: ReactNode; alert?: boolean }) {
  return (
    <div className={tone === undefined ? "note" : `note ${tone}`} role={alert ? "alert" : "note"}>
      <Icon name={icon} />
      <div className="col grow" style={{ gap: 4 }}>
        {title !== undefined ? <p className="b">{title}</p> : null}
        {children !== undefined ? <div>{children}</div> : null}
        {action !== undefined ? <div className="row wrap" style={{ marginTop: 8 }}>{action}</div> : null}
      </div>
    </div>
  );
}
export const Offline = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useI18n();
  if (tooFast()) return <Note tone="warn" icon="clock" title={t("state.tooFast")} alert action={<Btn icon="refresh-cw" onClick={onRetry}>{t("common.tryAgain")}</Btn>}>{t("state.tooFastSub")}</Note>;
  return (
    <Note tone="warn" icon="wifi-off" title={t("state.offline")} alert action={<Btn icon="refresh-cw" onClick={onRetry}>{t("common.tryAgain")}</Btn>}>
      {t("state.offlineSub")}
    </Note>
  );
};
/** Nothing here yet: says so in one line, and what would change it. */
export const Nothing = ({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <section className="col" style={{ borderTop: "1px solid var(--border-strong)", padding: "24px 0", gap: 6 }}>
    <h2 className="h3">{title}</h2>
    {children !== undefined ? <p className="mu p">{children}</p> : null}
    {action !== undefined ? <div className="row wrap" style={{ marginTop: 6 }}>{action}</div> : null}
  </section>
);
export function Loading() {
  const { t } = useI18n();
  return (
    <div className="row mu" role="status" style={{ justifyContent: "center", padding: 40 }}>
      <Icon name="loader-circle" size={22} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}
/** A screen somebody else still builds: its name, and that it is not there yet. */
export function NotYet({ title }: { title: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <h1 className="h1">{title}</h1>
      <Nothing title={t("state.notYet")}>{t("state.notYetSub")}</Nothing>
    </>
  );
}
