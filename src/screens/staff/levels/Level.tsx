/** One level with everything it has, a new one, and the end of one. */
import { useState } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { YEARLY } from "../../../app/features.ts";
import { Note, Nothing } from "../../../components/States.tsx";
import { Back, Btn, SelectField, Switch, TextField } from "../../../components/ui.tsx";
import { yes } from "../../../data/core/rows.ts";
import { bringBack, changeOf, levelDraftOf, levelProblems, makeLevel, NEW_LEVEL, readLevels, saveLevel, takeOff, type LevelDraft, type LevelLine, type LevelsNow, type Period } from "../../../data/run/levels.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { Readiness, TeamPort } from "../../../staff/port.ts";
import { goTeam, tell } from "../../../staff/state.ts";
import { Ask, Read, usePeople, useSave } from "../settings/parts/shared.tsx";
import { useWhyNot } from "./Levels.tsx";
import { About, Opens, Prices, Switches, useProblem, type FieldsProps, useMark } from "./parts/fields.tsx";
import { AskPrice, SaveLevel } from "./parts/SaveLevels.tsx";
import { Announced } from "./parts/Selling.tsx";

export default function Level({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  const isNew = rest === "new";
  const mayEdit = port.me().can("levels", "update");
  return (
    <Read read={() => Promise.all([readLevels(port), port.readiness()])}>
      {([now, ready]) => {
        const line = isNew ? null : (now.levels.find((l) => l.id === rest) ?? undefined);
        return (
          <Page title={line?.name ?? t(isNew ? "rn.aNewLevel" : "team.levels")} sub={<Back href={teamHref("levels")} onGo={() => goTeam("levels")}>{t("team.levels")}</Back>}>
            {line === undefined || !mayEdit ? <Nothing title={t(mayEdit ? "state.notFound" : "rn.ownerSetsTitle")}>{t(mayEdit ? "state.notFoundSub" : "rn.ownerSets")}</Nothing> : <Form key={line?.id ?? "new"} port={port} now={now} ready={ready} line={line} />}
          </Page>
        );
      }}
    </Read>
  );
}

function Form({ port, now, ready, line }: { port: TeamPort; now: LevelsNow; ready: Readiness | null; line: LevelLine | null }) {
  const { t } = useI18n();
  const mark = useMark();
  const people = usePeople();
  const problem = useProblem();
  const whyNot = useWhyNot(now, ready);
  const save = useSave();
  const [draft, setDraft] = useState<LevelDraft>(() => (line === null ? NEW_LEVEL : levelDraftOf(line, mark)));
  const [tried, setTried] = useState(false);
  const [sheet, setSheet] = useState<"save" | "off" | "price" | null>(null);
  const put = (part: Partial<LevelDraft>) => setDraft((d) => ({ ...d, ...part }));
  const breaks = (part: Partial<LevelDraft["breaks"]>) => put({ breaks: { ...draft.breaks, ...part } });
  const wrong = tried ? levelProblems(draft) : [];
  const why = whyNot(draft);
  // Sold only where nothing speaks against it: a switch that cannot be pressed must not save as on.
  const real: LevelDraft = { ...draft, onShop: draft.onShop && why === null };
  const fields: FieldsProps = { now, line, draft, wrong, put };
  const n = line?.members.length ?? 0;
  const change = line === null ? null : changeOf(line, real);
  const periods: Period[] = ["week", "month", ...(YEARLY || line?.period === "year" ? (["year"] as const) : []), ...(line?.period === "day" ? (["day"] as const) : [])];

  const press = () => {
    setTried(true);
    if (levelProblems(draft).length > 0) return;
    if (line === null) return void save.run(() => makeLevel(port, now, real), (id) => { tell(t(real.onShop ? "rn.levelOnSale" : "rn.levelMade")); goTeam("level", id); });
    if (change!.kind !== "none") return setSheet("save");
    void save.run(() => saveLevel(port, now, line, real), () => tell(t(n === 0 || change!.gains.length === 0 ? "rn.saved" : n === 1 ? "rn.savedGainOne" : "rn.savedGain", { people: people(n) })));
  };
  const num = (label: string, field: Parameters<typeof problem>[1], value: string, on: (v: string) => void, hint?: string) => <TextField label={label} inputMode="numeric" value={value} hint={hint} error={problem(wrong, field)} onChange={(e) => on(e.target.value)} />;
  const units = t(`rn.unit.${draft.period}`);

  return (
    <>
      {line === null ? <p className="rn-lead">{t("rn.newLevelSub")}</p> : <p className="mu">{t(n === 0 ? "rn.nobodyHas" : n === 1 ? "rn.haveItOne" : "rn.haveIt", { people: people(n) })}</p>}
      {line !== null && !line.active ? <Note title={t("rn.isAway")} action={<Btn busy={save.busy} onClick={() => void save.run(() => bringBack(port, line.id))}>{t("rn.bringBack")}</Btn>}>{t("rn.isAwaySub")}</Note> : null}
      <div className="rn-form">
        <TextField label={t("rn.name")} maxLength={80} value={draft.name} error={problem(wrong, "name")} hint={line === null ? t("rn.levelNameHint") : undefined} onChange={(e) => put({ name: e.target.value })} />
        <About {...fields} />
        <div className="rn-pair">
          <SelectField label={t("rn.charged")} value={draft.period} disabled={n > 0} onPick={(v) => put({ period: v as Period })} options={periods.map((p) => ({ value: p, label: t(`rn.by.${p}`) }))} hint={n > 0 ? t("rn.periodFixed") : YEARLY ? undefined : t("rn.yearLater")} />
          {num(t("rn.everyMany", { unit: units }), "every", draft.every, (every) => put({ every }))}
        </div>
        <Prices trials={ready?.trials !== false} {...fields} />
        <div className="rn-pair">
          <TextField label={t("rn.joiningFee")} aside={t("rn.optional")} inputMode="decimal" value={draft.joiningFee} error={problem(wrong, "joiningFee")} hint={t("rn.joiningFeeHint")} onChange={(e) => put({ joiningFee: e.target.value })} />
          {num(t("rn.endsAfter", { unit: units }), "endsAfter", draft.endsAfter, (endsAfter) => put({ endsAfter }), t("rn.endsAfterHint"))}
        </div>
        {yes(now.settings["sells_eu"]) || !draft.minimum || Number(draft.minimum) <= 1 ? null : <p className="s mu">{t("rn.minimumHint")}</p>}
        <Opens {...fields} />
        <Switches {...fields} whyNot={why} />
        {draft.breaks.on ? (
          <fieldset className="rn-set col">
            <legend>{t("rn.breaks")}</legend>
            <div className="rn-pair">
              {num(t("rn.breaksAYear"), "aYear", draft.breaks.aYear, (aYear) => breaks({ aYear }))}
              {num(t("rn.breakNotice"), "breakNotice", draft.breaks.notice, (notice) => breaks({ notice }), t("rn.breakNoticeHint"))}
              {num(t("rn.shortest", { unit: units }), "shortest", draft.breaks.shortest, (shortest) => breaks({ shortest }))}
              {num(t("rn.longest", { unit: units }), "longest", draft.breaks.longest, (longest) => breaks({ longest }))}
            </div>
            <Switch checked={draft.breaks.movesTerm} onChange={(movesTerm) => breaks({ movesTerm })} label={t("rn.movesTerm")} sub={t("rn.movesTermSub")} />
          </fieldset>
        ) : null}
        {save.failed}
        <div className="rn-foot">
          <Btn kind="primary" large busy={save.busy} disabled={change !== null && !change.any} onClick={press}>{t(line === null ? "rn.makeIt" : "rn.save")}</Btn>
          {line === null ? null : (
            <>
              {n > 0 ? <Btn large onClick={() => setSheet("price")}>{t("rn.whatTheyPay")}</Btn> : null}
              <span className="grow" />
              {line.active && (line.onShop || n === 0) ? <Btn kind="quiet" className="danger" onClick={() => setSheet("off")}>{t(n === 0 ? "rn.endLevel" : "rn.takeOff")}</Btn> : null}
            </>
          )}
        </div>
      </div>
      {line !== null && !line.onShop && n > 0 ? <Note title={t("rn.offOffer")}>{t("rn.endOthers")}</Note> : null}
      {line === null ? null : <Announced now={{ ...now, notices: now.notices.filter((x) => x.levels.includes(line.id)) }} />}
      {sheet === "save" && line !== null ? <SaveLevel port={port} now={now} item={{ line, draft: real }} onDone={(saved) => { setSheet(null); if (saved) { tell(t("rn.saved")); goTeam("levels"); } }} /> : null}
      {sheet === "price" && line !== null ? <AskPrice port={port} levelId={line.id} name={line.name} onClose={() => setSheet(null)} /> : null}
      {sheet === "off" && line !== null ? (
        <Ask danger title={t(n === 0 ? "rn.endNamed" : "rn.offNamed", { name: line.name })} label={t(n === 0 ? "rn.endLevel" : "rn.takeOff")} busy={save.busy} failed={save.failed} onClose={() => setSheet(null)} onDo={() => void save.run(() => takeOff(port, line.id, n === 0), () => { setSheet(null); setDraft((d) => ({ ...d, onShop: false })); tell(t(n === 0 ? "rn.ended" : "rn.isOff", { name: line.name })); if (n === 0) goTeam("levels"); })}>
          <p>{t(n === 0 ? "rn.endSub" : n === 1 ? "rn.offSubOne" : "rn.offSub", { people: people(n) })}</p>
          {n === 0 ? null : <p>{t("rn.endOthers")}</p>}
        </Ask>
      ) : null}
    </>
  );
}
