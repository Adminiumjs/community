import type { ReportSheetProps } from "../../app/pieces.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Nothing } from "../../components/States.tsx";
import { useI18n } from "../../i18n/index.tsx";

export default function ReportSheet({ onClose }: ReportSheetProps) {
  const { t } = useI18n();
  return (
    <Sheet title={t("legal.report")} onClose={() => onClose(null)}>
      <Nothing title={t("state.notYet")}>{t("state.notYetSub")}</Nothing>
    </Sheet>
  );
}
