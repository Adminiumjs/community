/** The house rules, a line each, and what happens when somebody breaks one. */
import { hrefOf } from "../app/address.ts";
import type { MemberScreenProps } from "../app/screens.ts";
import { Loading, Nothing, Offline } from "../components/States.tsx";
import { Go } from "../components/ui.tsx";
import { readHouseRules } from "../data/order/mine.ts";
import { deciders } from "../data/order/reporting.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { useOr } from "../screens/visitor/report/parts.tsx";
import { go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";

export default function HouseRules({ port }: MemberScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const or = useOr();
  const read = useAsync(async () => {
    const [rules, names] = await Promise.all([readHouseRules(port), deciders(port).catch((): string[] => [])]);
    return { rules, names };
  }, [port]);
  const { rules, names } = read.status === "ready" ? read.value : { rules: null, names: [] };
  return (
    <div className="m-main" style={{ gap: 32 }}>
      <div className="col" style={{ gap: 10 }}>
        <h1 className="or-huge">{t("legal.houseRules")}</h1>
        {rules === null ? null : <p className="mu">{t("or.h.version", { n: rules.version })} {rules.from === null ? "" : t(rules.version > 1 ? "or.h.changed" : "or.h.since", { day: f.dayYear(rules.from) })}</p>}
      </div>
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <Offline onRetry={read.reload} /> : (
        <div className="or-page">
          <div className="col" style={{ gap: 18 }}>
            {rules === null || rules.rules.length === 0 ? <Nothing title={t("or.h.none")}>{t("or.h.noneSub")}</Nothing> : <ol className="or-rules">{rules.rules.map((r, i) => <li key={i}><span className="num" aria-hidden="true">{i + 1}</span><p dir="auto">{r}</p></li>)}</ol>}
            {rules?.what == null ? null : <div className="or-part"><h2 className="lab">{t("or.h.what")}</h2><p dir="auto">{rules.what}</p></div>}
          </div>
          <aside className="col" style={{ gap: 20 }}>
            <section className="yellow col" style={{ gap: 6 }}><h2 className="b">{t("or.h.breaks")}</h2><p>{t("or.h.breaksSub", { names: or(names) })}</p></section>
            <p><Go href={hrefOf("report")} onGo={() => go("report")}>{t("legal.report")}</Go></p>
          </aside>
        </div>
      )}
    </div>
  );
}
