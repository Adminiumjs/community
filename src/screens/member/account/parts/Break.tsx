/** A break by whole periods: its first and last day, what is closed meanwhile, and the next payment, all from Adminium's own offer. */
import { useState } from "react";

import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Facts, SelectField } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import type { Held } from "../../../../data/join/membership.ts";
import type { SpaceLine } from "../../../../data/join/offer.ts";
import { reasonOf } from "../../../../data/join/paying.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { useAsync } from "../../../../state/useAsync.ts";
import { useAct } from "./useAct.ts";

export function Break({ port, held, free, onDone }: { port: MemberPort; held: Held; free: SpaceLine[]; onDone: () => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { act, busy, error } = useAct(port);
  const [periods, setPeriods] = useState<number | undefined>(undefined);
  const { mine } = held;
  const terms = useAsync(() => port.memberships.previewPause(mine.id, periods), [port, mine.id, periods]);
  const none = <Btn large wide onClick={onDone}>{t("jn.noBreak")}</Btn>;
  const title = <h1 className="h1 jn-mid">{t("jn.break")}</h1>;
  if (terms.status === "loading") return <>{title}<Loading /></>;
  if (terms.status === "error") return <>{title}{reasonOf(terms.error) === null ? <Offline onRetry={terms.reload} /> : <p className="jn-lead">{t(reasonOf(terms.error) === "pauses-used" ? "jn.breaksUsed" : "jn.notNowAny")}</p>}{none}</>;
  const b = terms.value;
  const list = (names: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
  const unit = held.period;
  const every = held.level?.every ?? 1;
  const book = async () => {
    if (await act(() => port.memberships.pause(mine.id, { periods: b.periods, quote: b.quote }))) onDone();
    // The days moved on while the page was open: they are read again, and nothing was booked.
    else terms.reload();
  };
  const closed = held.level?.opens.map((s) => s.name) ?? [];
  return (
    <>
      {title}
      {b.longest > b.shortest ? <SelectField label={t("jn.howLong")} value={String(b.periods)} onPick={(v) => setPeriods(Number(v))} options={Array.from({ length: b.longest - b.shortest + 1 }, (_, i) => b.shortest + i).map((n) => ({ value: String(n), label: f.count(n * every, unit) }))} /> : null}
      <Facts rows={[[t("jn.from"), f.dayYear(b.from)], [t("jn.until2"), f.dayYear(b.until)]]} />
      <p className="jn-lead">{closed.length === 0 ? "" : `${t("jn.breakClosed", { spaces: list(closed) })} `}{rich("jn.breakMoney", { from: f.day(b.from), price: f.money(held.nextPrice), day: f.day(b.until) })}</p>
      {b.fee === null ? null : <p className="b">{t("jn.breakFee", { price: f.money(Number(b.fee)) })}</p>}
      {b.movesTerm && b.termEndsAfter !== null ? <p>{t("jn.breakTerm", { day: f.dayYear(b.termEndsAfter) })}</p> : null}
      <p className="mu">{free.length === 0 ? "" : `${t("jn.breakStays", { spaces: list(free.map((s) => s.name)) })} `}{t("jn.breakWhole", { left: b.left })}</p>
      {error === null ? null : <Note tone="danger" icon="circle-alert" alert>{error}</Note>}
      <div className="col" style={{ gap: 10 }}>
        <Btn kind="primary" large wide busy={busy} onClick={() => void book()}>{b.fee === null ? t("jn.takeBreak") : t("jn.payNow", { price: f.money(Number(b.fee)) })}</Btn>
        {none}
      </div>
    </>
  );
}
