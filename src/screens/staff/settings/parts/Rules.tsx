/** The house rules: written as a draft, put in force as a new version that everybody who is in is told of. */
import { useState } from "react";

import { teamHref } from "../../../../app/address.ts";
import { Note } from "../../../../components/States.tsx";
import { Btn, TextBox, TextField } from "../../../../components/ui.tsx";
import { publishRules, readRules, saveRulesDraft, type RulesNow } from "../../../../data/run/settings.ts";
import { memberAddress } from "../../../../data/run/start.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { Ask, Read, usePeople, useSave } from "./shared.tsx";

export const RulesPart = ({ port }: { port: TeamPort }) => <Read read={() => readRules(port)}>{(now) => <Rules key={now.current?.id ?? "none"} port={port} now={now} />}</Read>;
function Rules({ port, now }: { port: TeamPort; now: RulesNow }) {
  const { t } = useI18n();
  const f = useFormat();
  const people = usePeople();
  const save = useSave();
  const [body, setBody] = useState(now.draft?.body ?? now.current?.body ?? "");
  const [what, setWhat] = useState(now.draft?.what ?? "");
  const [tried, setTried] = useState(false);
  const [sure, setSure] = useState(false);
  const same = body.trim() === (now.current?.body ?? "").trim();
  const changedBefore = now.current !== null;
  const press = () => {
    setTried(true);
    if (body.trim() !== "" && (!changedBefore || what.trim() !== "")) setSure(true);
  };
  return (
    <div className="rn-form">
      {now.current === null ? <Note title={t("rn.noRules")}>{t("rn.noRulesSub")}</Note> : <p className="mu">{t("rn.rulesVersion", { n: now.current.version, day: now.current.from === null ? "" : f.dayYear(now.current.from) })} <a href={memberAddress("house-rules", teamHref("today"), window.location.origin)} target="_blank" rel="noreferrer">{t("rn.seeRules")}</a></p>}
      {now.draft !== null ? <Note>{t("rn.rulesDraft")}</Note> : null}
      <TextBox label={t("legal.houseRules")} rows={12} maxLength={20000} value={body} hint={t("rn.rulesHint")} error={tried && body.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setBody(e.target.value)} />
      {body.trim() === "" ? <Btn className="start" onClick={() => setBody(t("rn.rulesSample"))}>{t("rn.useSample")}</Btn> : null}
      {changedBefore ? <TextField label={t("rn.whatChanged")} maxLength={500} value={what} hint={t("rn.whatChangedHint")} error={tried && what.trim() === "" ? t("rn.errNotice") : null} onChange={(e) => setWhat(e.target.value)} /> : null}
      {save.failed}
      <div className="rn-foot">
        <Btn kind="primary" large disabled={same} busy={save.busy} onClick={press}>{t("rn.putInForce")}</Btn>
        <Btn large disabled={body.trim() === "" || same || save.busy} onClick={() => void save.run(() => saveRulesDraft(port, now, body, what), () => tell(t("rn.draftKept")))}>{t("rn.keepDraft")}</Btn>
      </div>
      {sure ? <Ask title={t("rn.putInForceTitle")} label={t("rn.putInForce")} busy={save.busy} failed={save.failed} onClose={() => setSure(false)} onDo={() => void save.run(() => publishRules(port, now, body, what), () => { setSure(false); tell(t("rn.rulesStand")); })}><p>{now.members === 0 ? t("rn.rulesNobody") : t("rn.rulesTold", { people: people(now.members) })}</p></Ask> : null}
    </div>
  );
}
