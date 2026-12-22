import type { MemberScreenProps } from "../../../app/screens.ts";
import { NotYet } from "../../../components/States.tsx";
import { useI18n } from "../../../i18n/index.tsx";

export default function Spaces(_: MemberScreenProps) {
  const { t } = useI18n();
  return <NotYet title={t("nav.spaces")} />;
}
