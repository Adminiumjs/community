import type { BanSheetProps } from "../../../app/pieces.tsx";
import { Sheet } from "../../../components/Sheet.tsx";
import { Nothing } from "../../../components/States.tsx";
import { useI18n } from "../../../i18n/index.tsx";

export default function BanSheet({ onClose }: BanSheetProps) {
  const { t } = useI18n();
  return (
    <Sheet title={t("team.ban")} onClose={() => onClose(null)}>
      <Nothing title={t("state.notYet")}>{t("state.notYetSub")}</Nothing>
    </Sheet>
  );
}
