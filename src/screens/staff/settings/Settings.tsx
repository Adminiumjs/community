/** The settings, a page for each part. The list says what each is for, and where something is still missing. */
import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { Nothing } from "../../../components/States.tsx";
import { Back, Go, Icon, Tag, type IconName } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/core/rows.ts";
import { draftsLeft, isPart, PARTS, readCards, sellerMissing, type SettingsPart } from "../../../data/run/settings.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { Readiness, TeamPort } from "../../../staff/port.ts";
import { goTeam } from "../../../staff/state.ts";
import { JoiningPart } from "./parts/Joining.tsx";
import { LooksPart } from "./parts/Looks.tsx";
import { LawPart, MailPart, MoneyPart, NamePart, TalkingPart } from "./parts/Plain.tsx";
import { RulesPart } from "./parts/Rules.tsx";
import { Read } from "./parts/shared.tsx";
import { TeamPart } from "./parts/Team.tsx";

const ICONS: Record<SettingsPart, IconName> = { name: "pencil", looks: "image", joining: "door-open", talking: "message-square", rules: "scale", mail: "mail", money: "credit-card", law: "shield-check", team: "users" };
interface Now { row: Row; ready: Readiness | null; rules: boolean; card: boolean }
const read = async (port: TeamPort): Promise<Now | null> => {
  const [[row], ready, rules, cards] = await Promise.all([port.rows("settings", { most: 1 }), port.readiness(), port.rows("house_rules", { where: [{ column: "state", op: "eq", value: "current" }], most: 1 }), readCards(port)]);
  return row === undefined ? null : { row, ready, rules: rules.length > 0, card: cards.some((c) => c.active) };
};

export default function Settings({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const part = isPart(rest) ? rest : null;
  const title = part === null ? t("team.settings") : t(`rn.part.${part}`);
  return (
    <Page title={title} sub={part === null ? undefined : <Back href={teamHref("settings")} onGo={() => goTeam("settings")}>{t("team.settings")}</Back>}>
      {rest !== null && part === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : (
        <Read read={() => read(port)}>
          {(now) => (now === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : part === null ? <List now={now} /> : <Part part={part} port={port} now={now} />)}
        </Read>
      )}
    </Page>
  );
}
function Part({ part, port, now }: { part: SettingsPart; port: TeamPort; now: Now }) {
  const props = { port, row: now.row };
  switch (part) {
    case "name": return <NamePart {...props} />;
    case "looks": return <LooksPart {...props} />;
    case "joining": return <JoiningPart {...props} />;
    case "talking": return <TalkingPart {...props} />;
    case "rules": return <RulesPart port={port} />;
    case "mail": return <MailPart {...props} />;
    case "money": return <MoneyPart {...props} />;
    case "law": return <LawPart {...props} ready={now.ready} />;
    case "team": return <TeamPart port={port} />;
  }
}
function List({ now }: { now: Now }) {
  const { t } = useI18n();
  const missing: Partial<Record<SettingsPart, string>> = {
    ...(str(now.row["name"]) === null ? { name: t("rn.miss.name") } : {}),
    ...(now.rules ? {} : { rules: t("rn.miss.rules") }),
    ...(sellerMissing(now.row).length > 0 ? { law: t("rn.miss.seller") } : draftsLeft(now.ready).length > 0 ? { law: t(draftsLeft(now.ready).length === 1 ? "rn.miss.text" : "rn.miss.texts", { n: draftsLeft(now.ready).length }) } : {}),
    ...(now.card ? {} : { team: t("rn.miss.team") }),
  };
  return (
    <ul className="rn-parts">
      <li>
        <Go className="plain" href={teamHref("start")} onGo={() => goTeam("start")}>
          <Icon name="check" size={24} style={{ marginTop: 3 }} />
          <span className="grow"><span className="rn-name" style={{ display: "block" }}>{t("rn.startList")}</span><span className="mu">{t("rn.startListSub")}</span></span>
          <Icon name="arrow-right" />
        </Go>
      </li>
      {PARTS.map((p) => (
        <li key={p}>
          <Go className="plain" href={teamHref("settings", p)} onGo={() => goTeam("settings", p)}>
            <Icon name={ICONS[p]} size={24} style={{ marginTop: 3 }} />
            <span className="grow"><span className="rn-name" style={{ display: "block" }}>{t(`rn.part.${p}`)}</span><span className="mu">{t(`rn.partSub.${p}`)}</span>{missing[p] === undefined ? null : <span style={{ display: "block", marginTop: 4 }}><Tag tone="warn">{missing[p]}</Tag></span>}</span>
            <Icon name="arrow-right" />
          </Go>
        </li>
      ))}
    </ul>
  );
}
