/** Every level beside the others: what it costs, what it opens, and one button that saves what was changed, level by level. */
import { useState } from "react";

import type { TeamScreenProps } from "../../../app/screens.ts";
import { teamHref } from "../../../app/address.ts";
import { YEARLY } from "../../../app/features.ts";
import { Note } from "../../../components/States.tsx";
import { Btn, Go, Tag } from "../../../components/ui.tsx";
import { whyNotForSale, type NotForSale } from "../../../data/core/selling.ts";
import { yes } from "../../../data/core/rows.ts";
import { changeOf, columnsOf, levelDraftOf, levelProblems, levelValues, readLevels, saveLevel, sumOf, yearDraft, type LevelDraft, type LevelLine, type LevelsNow } from "../../../data/run/levels.ts";
import { memberAddress } from "../../../data/run/start.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { Readiness, TeamPort } from "../../../staff/port.ts";
import { goTeam, tell } from "../../../staff/state.ts";
import { Read, useNames, usePeople, useSave } from "../settings/parts/shared.tsx";
import { About, Opens, PER, Prices, Switches, useLength, type FieldsProps, useMark } from "./parts/fields.tsx";
import { SaveLevel, type ToSave } from "./parts/SaveLevels.tsx";
import { Announced, Missing, OnSale, ReadOnce } from "./parts/Selling.tsx";

const WHY: Record<NotForSale, MessageKey> = { yearly: "sell.yearly", approval: "sell.approval", "no-price": "sell.noPrice", "no-name": "sell.noName", "opens-nothing": "sell.opensNothing", "no-seller": "sell.noSeller", "no-texts": "sell.noTexts" };
/** The texts nobody sells without. */
const SELLS_BY = ["terms", "withdrawal_info"] as const;
export const useWhyNot = (now: LevelsNow, ready: Readiness | null) => {
  const { t } = useI18n();
  return (d: LevelDraft): string | null => {
    const opens = now.spaces.filter((s) => s.access !== "all" && d.spaces.includes(s.id)).length;
    const why = whyNotForSale(levelValues(d), now.settings, { opens, ...(ready === null ? {} : { texts: SELLS_BY.every((kind) => ready.legal.some((x) => x.kind === kind && x.published)) }) });
    return why === null ? null : t(WHY[why]);
  };
};

export default function Levels({ port }: TeamScreenProps) {
  const { t } = useI18n();
  const mayEdit = port.me().can("levels", "update");
  return (
    <Page title={t("team.levels")} actions={mayEdit ? <Btn icon="plus" onClick={() => goTeam("level", "new")}>{t("rn.addLevel")}</Btn> : undefined}>
      <Read read={() => Promise.all([readLevels(port), port.readiness()])}>{([now, ready]) => (mayEdit ? <Edit port={port} now={now} ready={ready} /> : <Look now={now} />)}</Read>
    </Page>
  );
}

function Edit({ port, now, ready }: { port: TeamPort; now: LevelsNow; ready: Readiness | null }) {
  const { t } = useI18n();
  const mark = useMark();
  const save = useSave();
  const whyNot = useWhyNot(now, ready);
  const people = usePeople();
  const [drafts, setDrafts] = useState<Record<string, LevelDraft>>({});
  const [years, setYears] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [queue, setQueue] = useState<ToSave[]>([]);
  const columns = columnsOf(now.levels);
  const onSale = now.levels.filter((l) => l.active && l.onShop && whyNot(levelDraftOf(l)) === null).length;
  const draftFor = (l: LevelLine) => drafts[l.id] ?? levelDraftOf(l, mark);
  const yearFor = (l: LevelLine, year: LevelLine | null) => years[l.id] ?? (year === null ? "" : year.price.toFixed(2));
  const forget = (id: string) => {
    setDrafts(({ [id]: _, ...rest }) => rest);
    setYears(({ [id]: _, ...rest }) => rest);
  };

  const press = () => {
    setTried(true);
    if (columns.some(({ line }) => levelProblems(draftFor(line)).length > 0)) return;
    const items: ToSave[] = [];
    for (const { line, year } of columns) {
      const draft = draftFor(line);
      if (changeOf(line, draft).any) items.push({ line, draft });
      const typed = yearFor(line, year);
      if (YEARLY && years[line.id] !== undefined && sumOf(typed) !== null && (year === null || sumOf(typed) !== year.price)) items.push({ line: year, draft: yearDraft(draft, typed) });
    }
    if (items.length === 0) return tell(t("rn.nothingChanged"));
    void next(items);
  };
  /** What concerns nobody is saved at once; the first that concerns somebody opens its sheet. */
  const next = async (items: ToSave[]) => {
    const [item, ...rest] = items;
    if (item === undefined) {
      setQueue([]);
      setTried(false);
      return tell(t("rn.saved"));
    }
    if (item.line !== null && changeOf(item.line, item.draft).kind === "none") {
      const { line, draft } = item;
      await save.run(() => saveLevel(port, now, line, draft), () => { forget(line.id); void next(rest); });
      return;
    }
    setQueue(items);
  };
  const done = (saved: boolean) => {
    const [item, ...rest] = queue;
    if (item?.line != null) forget(item.line.id);
    if (rest.length > 0 && saved) void next(rest);
    else {
      setQueue([]);
      if (saved) tell(t("rn.saved"));
    }
  };

  return (
    <>
      <OnSale port={port} now={now} n={onSale} onAdd={now.levels.length === 0 ? () => goTeam("level", "new") : null} />
      <Missing port={port} now={now} ready={ready} />
      <div className="rn-levels">
        <Free now={now} mine={port.me().can("settings", "update")} />
        {columns.map(({ line, year }) => {
          const draft = draftFor(line);
          const fields: FieldsProps = { now, line, draft, wrong: tried ? levelProblems(draft) : [], put: (part) => setDrafts((all) => ({ ...all, [line.id]: { ...(all[line.id] ?? levelDraftOf(line)), ...part } })) };
          return (
            <article key={line.id} className="rn-level" aria-label={line.name}>
              <div className="row between wrap" style={{ minHeight: 44 }}><h2>{line.name}</h2><span className="mu">{people(line.members.length + (year?.members.length ?? 0))}</span></div>
              {line.onShop ? null : <Note title={t("rn.offOffer")}>{t(line.members.length > 0 ? "rn.offOfferSub" : "rn.offOfferNobody")}</Note>}
              <About {...fields} />
              <Prices trials={ready?.trials !== false} {...fields} {...(line.period === "month" && line.every === 1 ? { year: yearFor(line, year), onYear: (price: string) => setYears((all) => ({ ...all, [line.id]: price })) } : {})} />
              <Opens {...fields} />
              <Switches {...fields} whyNot={whyNot(draft)} />
              <Go href={teamHref("level", line.id)} onGo={() => goTeam("level", line.id)} className="start">{t("rn.moreOn", { name: line.name })}</Go>
            </article>
          );
        })}
      </div>
      {save.failed}
      <div className="rn-foot">
        {columns.length === 0 ? null : <Btn kind="primary" large busy={save.busy} onClick={press}>{t("rn.save")}</Btn>}
        <a className="btn btn-l" href={memberAddress("levels", teamHref("today"), window.location.origin)} target="_blank" rel="noreferrer">{t("rn.seeOffer")}</a>
      </div>
      <Put now={now} />
      <Announced now={now} />
      <ReadOnce port={port} now={now} />
      {queue[0] !== undefined ? <SaveLevel key={queue[0].line?.id ?? "year"} port={port} now={now} item={queue[0]} onDone={done} /> : null}
    </>
  );
}
/** What everybody has who joined, with or without a level. */
function Free({ now, mine }: { now: LevelsNow; /** The settings are theirs to change. */ mine: boolean }) {
  const { t } = useI18n();
  const people = usePeople();
  const names = useNames();
  const all = now.spaces.filter((s) => s.access === "all" && s.open).map((s) => s.name);
  const on = yes(now.settings["free_joining"]);
  return (
    <article className="rn-level" aria-label={t("rn.withoutLevel")}>
      <div className="row between wrap" style={{ minHeight: 44 }}><h2>{t("rn.withoutLevel")}</h2><span className="mu">{people(now.without)}</span></div>
      <p className="rn-free">{t("rn.free")}</p>
      <p>{t(on ? "rn.freeOn" : "rn.freeOff")}</p>
      <div>
        <p className="b">{t("rn.opens")}</p>
        <p>{all.length === 0 ? t("rn.opensNothing") : names(all)}</p>
      </div>
      {mine ? <Go href={teamHref("settings", "joining")} onGo={() => goTeam("settings", "joining")} className="start">{t("rn.whoMayJoinLink")}</Go> : null}
      <Go href={teamHref("spaces")} onGo={() => goTeam("spaces")} className="start">{t("rn.whoSeesLink")}</Go>
    </article>
  );
}
/** Put away: nobody has them, and nobody can buy them. */
function Put({ now }: { now: LevelsNow }) {
  const { t } = useI18n();
  const shown = new Set(columnsOf(now.levels).flatMap(({ line, year }) => [line.id, year?.id]));
  const rest = now.levels.filter((l) => !shown.has(l.id));
  if (rest.length === 0) return null;
  return (
    <section className="col" style={{ gap: 4 }}>
      <h2 className="h3">{t("rn.putAway")}</h2>
      <ul>{rest.map((l) => <li key={l.id} className="rn-line row between"><span>{l.name}</span><Go href={teamHref("level", l.id)} onGo={() => goTeam("level", l.id)} aria-label={t("rn.lookNamed", { name: l.name })}>{t("rn.look")}</Go></li>)}</ul>
    </section>
  );
}
/** The team reads the levels, to know what members have; prices and texts are the owner's. */
function Look({ now }: { now: LevelsNow }) {
  const { t } = useI18n();
  const f = useFormat();
  const people = usePeople();
  const names = useNames();
  const length = useLength();
  return (
    <>
      <Note>{t("rn.ownerSets")}</Note>
      <div className="rn-levels">
        <Free now={now} mine={false} />
        {columnsOf(now.levels).map(({ line: l, year }) => (
          <article key={l.id} className="rn-level" aria-label={l.name}>
            <div className="row between wrap" style={{ minHeight: 44 }}><h2>{l.name}</h2><span className="mu">{people(l.members.length + (year?.members.length ?? 0))}</span></div>
            {l.onShop ? null : <p><Tag>{t("rn.offOffer")}</Tag></p>}
            <p style={{ fontSize: 18 }}>{l.about}</p>
            <div className="rn-pair">
              <div><p className="s mu">{l.every === 1 ? t(PER[l.period]) : t("rn.every", { time: length(l, 1) })}</p><p className="b num" style={{ fontSize: 19 }}>{f.money(l.price)}</p></div>
              {year === null ? null : <div><p className="s mu">{t("rn.aYear")}</p><p className="b num" style={{ fontSize: 19 }}>{f.money(year.price)}</p></div>}
            </div>
            <div><p className="b">{t("rn.opens")}</p><p>{l.spaces.length === 0 ? t("rn.opensNothing") : names(now.spaces.filter((s) => l.spaces.includes(s.id)).map((s) => s.name))}</p></div>
          </article>
        ))}
      </div>
      <Announced now={now} />
    </>
  );
}
