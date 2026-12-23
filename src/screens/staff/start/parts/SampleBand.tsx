import { useState } from "react";

import { Btn, Icon } from "../../../../components/ui.tsx";
import { useI18n } from "../../../../i18n/index.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { Ask, useSave } from "../../settings/parts/shared.tsx";

export function SampleBand({ port, trial, onGone }: { port: TeamPort; /** Only what was made while payments were tried out. */ trial: boolean; onGone?: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [sure, setSure] = useState(false);
  return (
    <div className="band" role="status">
      <div className="wide row wrap" style={{ gap: 18 }}>
        <Icon name="info" />
        <p className="grow"><b className="b">{t(trial ? "rn.isTrial" : "rn.isSample")}</b> {t(trial ? "rn.isTrialSub" : "rn.isSampleSub")}</p>
        <Btn onClick={() => setSure(true)}>{t("rn.removeIt")}</Btn>
      </div>
      {sure ? <Ask title={t(trial ? "rn.removeTrial" : "rn.removeSample")} label={t("rn.removeIt")} busy={save.busy} failed={save.failed} onClose={() => setSure(false)} onDo={() => void save.run(() => port.setSample(false), () => { setSure(false); onGone?.(); })}><p>{t(trial ? "rn.removeTrialSub" : "rn.removeSampleSub")}</p></Ask> : null}
    </div>
  );
}
