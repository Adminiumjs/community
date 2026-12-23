import { useState } from "react";

import { Btn, Icon } from "../../../../components/ui.tsx";
import { useI18n } from "../../../../i18n/index.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { Ask, useSave } from "../../settings/parts/shared.tsx";

export function SampleBand({ port, onGone }: { port: TeamPort; onGone?: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [sure, setSure] = useState(false);
  return (
    <div className="band" role="status">
      <div className="wide row wrap" style={{ gap: 18 }}>
        <Icon name="info" />
        <p className="grow"><b className="b">{t("rn.isSample")}</b> {t("rn.isSampleSub")}</p>
        <Btn onClick={() => setSure(true)}>{t("rn.removeIt")}</Btn>
      </div>
      {sure ? <Ask title={t("rn.removeSample")} label={t("rn.removeIt")} busy={save.busy} failed={save.failed} onClose={() => setSure(false)} onDo={() => void save.run(() => port.setSample(false), () => { setSure(false); onGone?.(); })}><p>{t("rn.removeSampleSub")}</p></Ask> : null}
    </div>
  );
}
