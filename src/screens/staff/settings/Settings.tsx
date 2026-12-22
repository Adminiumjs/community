import type { TeamScreenProps } from "../../../app/screens.ts";
import { Nothing } from "../../../components/States.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { Page } from "../../../staff/Frame.tsx";

export default function Settings(_: TeamScreenProps) {
  const { t } = useI18n();
  return (
    <Page title={t("team.settings")}>
      <Nothing title={t("state.notYet")}>{t("state.notYetSub")}</Nothing>
    </Page>
  );
}
