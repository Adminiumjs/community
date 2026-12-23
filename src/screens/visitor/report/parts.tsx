/** Pieces of keeping order that more than one page draws. */
import { useId, type ReactNode } from "react";

import { Radio } from "../../../components/ui.tsx";
import type { Reason } from "../../../data/order/reporting.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import "./order.css";

/** What is wrong, as somebody inside is asked, and as the team reads it. */
export const REASON: Record<Reason, MessageKey> = { illegal: "or.why.illegal", intimate: "or.why.intimate", copyright: "or.why.copyright", about_me: "or.why.about_me", rude: "or.why.rude", spam: "or.why.spam", off_topic: "or.why.off_topic", other: "or.why.other" };

/** One of a few, with the question over them. */
export function OneOf<V extends string>({ name, legend, options, value, onPick, error = null, wide = false }: { name: string; legend: ReactNode; options: readonly { value: V; label: ReactNode; sub?: ReactNode }[]; value: V | null; onPick: (value: V) => void; error?: ReactNode; /** Two beside each other where there is room. */ wide?: boolean }) {
  const wrong = error !== null && error !== undefined;
  // A sheet asks the same over a page that asks it too: each is a group of its own.
  const group = `${name}${useId()}`;
  return (
    <fieldset className="or-set" aria-invalid={wrong ? true : undefined}>
      <legend>{legend}</legend>
      <div className={wide ? "or-reasons" : undefined}>
        {options.map((o) => <Radio key={o.value} name={group} checked={o.value === value} onChange={() => onPick(o.value)} label={o.label} {...(o.sub === undefined ? {} : { sub: o.sub })} />)}
      </div>
      {wrong ? <p className="s b or-wrong" role="alert">{error}</p> : null}
    </fieldset>
  );
}
/** "Mara or Ben", or the words for it where nobody is named. */
export function useOr(): (names: readonly string[], and?: boolean) => string {
  const { t, locale } = useI18n();
  return (names, and = false) => (names.length === 0 || names.length > 3 ? t("or.theTeam") : new Intl.ListFormat(locale.startsWith("en") ? "en-GB" : locale, { type: and ? "conjunction" : "disjunction" }).format(names.map((n) => n.trim().split(/\s+/)[0] ?? n)));
}
