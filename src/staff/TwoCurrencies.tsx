/**
 * Adminium's own currency, which the team's screens print, is not the one of the community's settings, in which every level is
 * sold. Nobody can say from here which one the prices were typed in, so the owner is asked; until then nothing is sold online
 * (`data/core/live.ts`). A membership that runs keeps the currency it was sold in: with one, only that currency is left.
 */
import { Note } from "../components/States.tsx";
import { Btn } from "../components/ui.tsx";
import { codeOf, type Row } from "../data/core/rows.ts";
import { saveSettings } from "../data/run/settings.ts";
import { BOUND } from "../data/run/who.ts";
import { useI18n } from "../i18n/index.tsx";
import { useSave } from "../screens/staff/settings/parts/shared.tsx";
import { useAsync } from "../state/useAsync.ts";
import type { TeamPort } from "./port.ts";
import { team, useTeam } from "./state.ts";

/** One currency from here on, in both places. Adminium's own first: the settings alone would leave the two apart. */
export async function chooseCurrency(port: TeamPort, row: Row, code: string): Promise<Row> {
  if (code !== codeOf(port.currency())) await port.setCurrency(code);
  return saveSettings(port, row, { currency: code });
}

export function TwoCurrencies() {
  const { port, settings } = useTeam((s) => s);
  const sold = codeOf(settings?.["currency"]);
  return port === null || settings === null || sold === null || sold === codeOf(port.currency()) ? null : <Choice key={sold} port={port} row={settings} sold={sold} />;
}
function Choice({ port, row, sold }: { port: TeamPort; row: Row; sold: string }) {
  const { t, locale } = useI18n();
  const saving = useSave();
  const version = useTeam((s) => s.version);
  const read = useAsync(() => Promise.all([port.adminium(), port.page("memberships", { where: [{ column: "status", op: "in", value: BOUND }], limit: 1 })]), [port, version]);
  if (read.status !== "ready") return null;
  const [{ currency, mayChange }, { total: running }] = read.value;
  const own = codeOf(currency);
  // Where Adminium has none of its own, there is only one.
  if (own === null || own === sold) return null;
  const names = new Intl.DisplayNames([locale], { type: "currency" });
  // The settings take any three letters, and "£" too: what is no currency's code is said as it was typed, and can only be replaced.
  const isCode = (code: string) => /^[A-Z]{3}$/.test(code);
  const name = (code: string) => (isCode(code) ? `${names.of(code) ?? code} (${code})` : code);
  const bound = running > 0 && isCode(sold);
  const whole = mayChange && isCode(sold);
  const choices = [...(bound ? [] : [own]), ...(whole ? [sold] : [])];
  const pick = (code: string) => void saving.run(() => chooseCurrency(port, row, code), (saved) => team.set({ settings: saved }));
  const owner = port.me().can("settings", "update");
  return (
    <div className="wide" style={{ paddingTop: 16 }}>
      <Note tone="warn" icon="circle-alert" title={t("cur.title")} alert action={owner && choices.length > 0 ? choices.map((code) => <Btn key={code} busy={saving.busy} onClick={() => pick(code)}>{name(code)}</Btn>) : undefined}>
        <p>{t("cur.text", { a: name(own), b: name(sold) })}</p>
        {owner ? (
          <>
            <p>{bound ? t("cur.bound", { b: name(sold) }) : <><b>{t("cur.ask")}</b> {t("cur.stays")}</>}</p>
            {isCode(sold) ? <p>{t(whole ? "cur.whole" : bound ? "cur.boundAdmin" : "cur.admin", { b: name(sold) })}</p> : null}
            {saving.failed}
          </>
        ) : <p>{t("cur.owner")}</p>}
      </Note>
    </div>
  );
}
