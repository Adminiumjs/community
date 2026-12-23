/** A part of the settings as a form: its fields, what is wrong with them, and one button that saves only what was changed. */
import { useState, type ReactNode } from "react";

import { Btn, SelectField, Switch, TextBox, TextField } from "../../../../components/ui.tsx";
import type { Row } from "../../../../data/core/rows.ts";
import { fieldProblem, FIELDS, saveSettings, settingsDraft, settingsPatch, type Draft } from "../../../../data/run/settings.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { team, tell } from "../../../../staff/state.ts";
import { useSave } from "./shared.tsx";

export interface PartProps { port: TeamPort; row: Row }
export interface Form { draft: Draft; put: (column: string, value: string | boolean) => void; error: (column: string) => string | null; patch: Row; save: (more?: Row, then?: () => void) => void; busy: boolean; failed: ReactNode; row: Row }

export function useForm({ port, row }: PartProps, columns: readonly string[]): Form {
  const { t } = useI18n();
  const saving = useSave();
  const [draft, setDraft] = useState<Draft>(() => settingsDraft(row, columns));
  const [tried, setTried] = useState(false);
  const patch = settingsPatch(row, draft);
  return {
    row, draft, patch, busy: saving.busy, failed: saving.failed,
    put: (column, value) => setDraft((d) => ({ ...d, [column]: value })),
    error: (column) => {
      const problem = tried ? fieldProblem(column, draft[column]!) : null;
      const { min, max } = FIELDS[column]!;
      return problem === null ? null : problem === "number" ? t("rn.errRange", { min: min ?? 0, max: max ?? 0 }) : t(`rn.err.${problem}`);
    },
    save: (more = {}, then) => {
      setTried(true);
      if (Object.entries(draft).some(([c, v]) => fieldProblem(c, v) !== null)) return;
      const values = { ...patch, ...more };
      if (Object.keys(values).length === 0) return tell(t("rn.nothingChanged"));
      void saving.run(() => saveSettings(port, row, values), (saved) => {
        team.set({ settings: saved });
        setTried(false);
        tell(t("rn.saved"));
        then?.();
      });
    },
  };
}
interface OneProps { form: Form; column: string; label: string; hint?: ReactNode; aside?: ReactNode }
export function Text({ form, column, label, hint, aside, type }: OneProps & { type?: string }) {
  const { kind, max } = FIELDS[column]!;
  const shared = { label, hint, aside, value: String(form.draft[column]), error: form.error(column) };
  if (kind === "long") return <TextBox {...shared} rows={6} maxLength={max} onChange={(e) => form.put(column, e.target.value)} />;
  return <TextField {...shared} type={type ?? (kind === "time" ? "time" : kind === "email" ? "email" : "text")} inputMode={kind === "number" ? "numeric" : kind === "percent" ? "decimal" : undefined} maxLength={kind === "number" || kind === "percent" ? 6 : max} onChange={(e) => form.put(column, e.target.value)} />;
}
export const Pick = ({ form, column, label, hint, options, disabled }: OneProps & { options: readonly { value: string; label: string }[]; disabled?: boolean }) => (
  <SelectField label={label} hint={hint} value={String(form.draft[column])} error={form.error(column)} options={options} disabled={disabled} onPick={(v) => form.put(column, v)} />
);
export const Yes = ({ form, column, label, sub }: { form: Form; column: string; label: string; sub?: string }) => <Switch checked={form.draft[column] === true} onChange={(on) => form.put(column, on)} label={label} sub={sub} />;
export function SaveRow({ form, onSave, children }: { form: Form; onSave?: () => void; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      {form.failed}
      <div className="rn-foot"><Btn kind="primary" large busy={form.busy} disabled={Object.keys(form.patch).length === 0} onClick={() => (onSave ?? form.save)()}>{t("rn.save")}</Btn>{children}</div>
    </>
  );
}
