/** The fields of a level, the same in its column and on its own page. */
import { YEARLY } from "../../../../app/features.ts";
import { Check, Switch, TextBox, TextField } from "../../../../components/ui.tsx";
import type { LevelDraft, LevelField, LevelLine, LevelsNow, Period } from "../../../../data/run/levels.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { useNames } from "../../settings/parts/shared.tsx";

export const PER: Record<Period, MessageKey> = { day: "rn.aDay", week: "rn.aWeek", month: "rn.aMonth", year: "rn.aYear" };
export interface FieldsProps { now: LevelsNow; line: LevelLine | null; draft: LevelDraft; wrong: readonly LevelField[]; put: (part: Partial<LevelDraft>) => void }

/** "3 months": a level's periods, as its price counts them. */
/** The decimal mark sums stand with in the fields. */
export function useMark(): string {
  const { locale } = useI18n();
  return new Intl.NumberFormat(locale).format(1.5).includes(",") ? "," : ".";
}
export function useLength() {
  const f = useFormat();
  return (d: { period: Period; every: number | string }, n: number) => f.count(n * Number(d.every), d.period);
}
export function useProblem() {
  const { t } = useI18n();
  const words: Record<LevelField, MessageKey> = { name: "rn.errName", price: "rn.errPrice", every: "rn.err1to12", freeDays: "rn.err0to90", joiningFee: "rn.errSum", minimum: "rn.err0to60", endsAfter: "rn.err1to120", aYear: "rn.err1to12", shortest: "rn.err1to12", longest: "rn.errLongest", breakNotice: "rn.err0to90" };
  return (wrong: readonly LevelField[], field: LevelField) => (wrong.includes(field) ? t(words[field]) : null);
}
export function About({ draft, put }: FieldsProps) {
  const { t } = useI18n();
  return <TextBox label={t("rn.whatItIs")} rows={3} maxLength={500} value={draft.about} onChange={(e) => put({ about: e.target.value })} />;
}
export function Prices({ draft, wrong, put, year, onYear, trials = true }: FieldsProps & { /** Whether Adminium gives free days at all. */ trials?: boolean; /** The year's price beside the month's, where a level can have both. */ year?: string; onYear?: (price: string) => void }) {
  const { t } = useI18n();
  const problem = useProblem();
  const length = useLength();
  const one = Number(draft.every) === 1;
  return (
    <>
      <div className="rn-pair">
        <TextField label={one ? t(PER[draft.period]) : t("rn.every", { time: length(draft, 1) })} inputMode="decimal" value={draft.price} error={problem(wrong, "price")} onChange={(e) => put({ price: e.target.value })} />
        {year === undefined ? null : <TextField label={t("rn.aYear")} inputMode="decimal" value={year} placeholder={t("rn.notOffered")} readOnly={!YEARLY} hint={YEARLY ? undefined : t("rn.yearLater")} onChange={(e) => onYear?.(e.target.value)} />}
      </div>
      <div className="rn-pair">
        <TextField label={t("rn.freeDays")} inputMode="numeric" value={draft.freeDays} placeholder="0" error={problem(wrong, "freeDays")} hint={trials || !(Number(draft.freeDays) > 0) ? undefined : t("rn.trialsOff")} onChange={(e) => put({ freeDays: e.target.value })} />
        <TextField label={t("rn.atLeast", { unit: t(`rn.unit.${draft.period}`) })} inputMode="numeric" value={draft.minimum} placeholder="1" error={problem(wrong, "minimum")} onChange={(e) => put({ minimum: e.target.value })} />
      </div>
    </>
  );
}
export function Opens({ now, draft, put }: FieldsProps) {
  const { t } = useI18n();
  const names = useNames();
  const all = now.spaces.filter((s) => s.access === "all").map((s) => s.name);
  const others = now.spaces.filter((s) => s.access === "levels" || draft.spaces.includes(s.id));
  return (
    <fieldset className="rn-set">
      <legend>{t("rn.opens")}</legend>
      {others.map((s) => <Check key={s.id} checked={draft.spaces.includes(s.id)} onChange={(on) => put({ spaces: on ? [...draft.spaces, s.id] : draft.spaces.filter((x) => x !== s.id) })} label={s.open ? s.name : t("rn.shutNamed", { name: s.name })} />)}
      {others.length === 0 ? <p className="mu">{t("rn.opensNothing")}</p> : null}
      {all.length > 0 ? <p className="s mu" style={{ marginTop: 4 }}>{t(all.length === 1 ? "rn.openToAllOne" : "rn.openToAll", { names: names(all) })}</p> : null}
    </fieldset>
  );
}
export function Switches({ draft, put, whyNot }: FieldsProps & { /** Why it can't be sold as it is, or null. */ whyNot: string | null }) {
  const { t } = useI18n();
  return (
    <div>
      <Switch checked={draft.breaks.on} onChange={(on) => put({ breaks: { ...draft.breaks, on } })} label={t("rn.mayBreak")} sub={t("rn.mayBreakSub", { units: t(`rn.wholes.${draft.period}`) })} />
      <Switch checked={draft.onShop && whyNot === null} disabled={whyNot !== null && !draft.onShop} onChange={(onShop) => put({ onShop })} label={t("rn.onOffer")} sub={whyNot ?? undefined} />
    </div>
  );
}
