/**
 * Saving levels, one after the other. Nobody's contract changes by a save: where somebody has the level, the sheet says who
 * keeps what, and the ways on are a level for new people or a notice in good time.
 */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, Tag, TextBox, TextField } from "../../../../components/ui.tsx";
import { changeOf, firstNoticeDay, forkLevel, makeLevel, mayDoNow, movePrices, priceStep, readLevels, saveLevel, sendNotice, sumOf, type LevelDraft, type LevelLine, type LevelsNow } from "../../../../data/run/levels.ts";
import { addDays } from "../../../../i18n/format.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { Read, useNames, usePeople, useSave } from "../../settings/parts/shared.tsx";

export interface ToSave { line: LevelLine | null; draft: LevelDraft }
interface Props { port: TeamPort; now: LevelsNow; item: ToSave; /** `saved`: false when it was left as it was. */ onDone: (saved: boolean) => void }

export function SaveLevel({ port, now, item, onDone }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const people = usePeople();
  const names = useNames();
  const save = useSave();
  const [step, setStep] = useState<"first" | "notice" | "ask">("first");
  const { line, draft } = item;
  const spaces = (ids: readonly string[]) => names(now.spaces.filter((s) => ids.includes(s.id)).map((s) => s.name));
  const price = f.money(sumOf(draft.price) ?? 0);

  if (line === null) {
    return (
      <Sheet title={t("rn.byTheYear", { name: draft.name })} onClose={() => onDone(false)} foot={<><Btn kind="primary" large busy={save.busy} onClick={() => void save.run(() => makeLevel(port, now, draft), () => onDone(true))}>{t("rn.offerYear")}</Btn><Btn large onClick={() => onDone(false)}>{t("rn.onlyMonth")}</Btn></>}>
        <p style={{ fontSize: 18 }}>{t("rn.yearIs", { price, month: f.money((sumOf(draft.price) ?? 0) / 12) })}</p>
        <p>{t("rn.yearRenews")}</p>
        <p className="mu">{t("rn.yearStays")}</p>
        {save.failed}
      </Sheet>
    );
  }
  const change = changeOf(line, draft);
  const n = people(line.members.length);
  const one = line.members.length === 1;
  const announced = mayDoNow(now, line.id);
  if (step === "ask") return <AskPrice port={port} levelId={line.id} name={draft.name} onClose={() => onDone(true)} />;
  if (step === "notice") return <Notice port={port} item={{ line, draft }} loses={spaces(change.loses)} onClose={() => onDone(false)} />;

  const everybody = () => void save.run(() => saveLevel(port, now, line, draft), () => (change.price !== null && line.members.length > 0 ? setStep("ask") : onDone(true)));
  if (change.kind === "rules" && announced)
    return (
      <Sheet title={t("rn.saveNamed", { name: line.name })} onClose={() => onDone(false)} foot={<><Btn kind="primary" large busy={save.busy} onClick={everybody}>{t("rn.nowForAll")}</Btn><Btn large onClick={() => onDone(false)}>{t("rn.notNow")}</Btn></>}>
        <p style={{ fontSize: 18 }}>{t(one ? "rn.wasAnnouncedOne" : "rn.wasAnnounced", { people: n })}</p>
        {change.loses.length > 0 ? <p>{t("rn.losesNow", { spaces: spaces(change.loses) })}</p> : null}
        {save.failed}
      </Sheet>
    );
  if (change.kind === "rules")
    return (
      <Sheet title={t("rn.saveNamed", { name: line.name })} onClose={() => onDone(false)} foot={<><Btn kind="primary" large busy={save.busy} onClick={() => void save.run(() => forkLevel(port, now, line, draft), () => onDone(true))}>{t("rn.forNew")}</Btn><Btn large onClick={() => setStep("notice")}>{t("rn.forAll")}</Btn></>}>
        <p style={{ fontSize: 18 }}>{t(one ? "rn.boughtAsWasOne" : "rn.boughtAsWas", { people: n })}</p>
        {change.loses.length > 0 ? <p>{t("rn.loses", { spaces: spaces(change.loses) })}</p> : null}
        {change.terms ? <p>{t("rn.termsHarder")}</p> : null}
        <p>{t("rn.forkSays", { name: line.name })}</p>
        {save.failed}
      </Sheet>
    );
  if (change.price !== null) {
    const [from, to] = [f.money(change.price.from), f.money(change.price.to)];
    const up = change.price.to > change.price.from;
    return (
      <Sheet title={t("rn.priceTitle", { name: line.name, price: to })} onClose={() => onDone(false)} foot={<><Btn kind="primary" large busy={save.busy} onClick={everybody}>{t(up ? "rn.raiseTo" : "rn.lowerTo", { price: to })}</Btn><Btn large onClick={() => onDone(false)}>{t("rn.keepPrice", { price: from })}</Btn></>}>
        <ul style={{ fontSize: 18 }}>
          <li className="rn-line"><b className="b">{t("rn.newPeople")}</b> {t("rn.payNew", { price: to })}</li>
          <li className="rn-line"><b className="b">{t(one ? "rn.theOnesOne" : "rn.theOnes", { people: n, name: line.name })}</b> {t(one ? "rn.keepOldOne" : "rn.keepOld", { price: from })}</li>
        </ul>
        {change.words ? <p>{t("rn.wordsToo")}</p> : null}
        <p>{t("rn.askNext")}</p>
        {save.failed}
      </Sheet>
    );
  }
  return (
    <Sheet title={t("rn.saveNamed", { name: line.name })} onClose={() => onDone(false)} foot={<><Btn kind="primary" large busy={save.busy} onClick={everybody}>{t("rn.forNew")}</Btn><Btn large onClick={() => setStep("notice")}>{t("rn.forAll")}</Btn></>}>
      <p style={{ fontSize: 18 }}>{t(one ? "rn.boughtOldTextOne" : "rn.boughtOldText", { people: n })}</p>
      {save.failed}
    </Sheet>
  );
}

/** Tells everybody on the level what changes, and from when: thirty days ahead at least, and the change itself waits for its day. */
function Notice({ port, item, loses, onClose }: { port: TeamPort; item: { line: LevelLine; draft: LevelDraft }; loses: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const people = usePeople();
  const save = useSave();
  const { line } = item;
  const first = firstNoticeDay(port);
  const [body, setBody] = useState(loses === "" ? "" : t("rn.noticeLoses", { name: line.name, spaces: loses }));
  const [from, setFrom] = useState(first);
  const [tried, setTried] = useState(false);
  const early = from < first;
  const send = () => {
    setTried(true);
    if (body.trim() === "" || early) return;
    void save.run(() => sendNotice(port, { title: t("rn.noticeTitle", { name: line.name }), body, from, worse: true, levels: [line.id] }), () => { onClose(); tell(t("rn.noticeSent", { day: f.day(from) })); });
  };
  return (
    <Sheet title={t(line.members.length === 1 ? "rn.tellThemOne" : "rn.tellThem", { people: people(line.members.length), name: line.name })} onClose={onClose} foot={<><Btn kind="primary" large busy={save.busy} onClick={send}>{t(line.members.length === 1 ? "rn.sendOne" : "rn.sendMails", { n: line.members.length })}</Btn><Btn large onClick={onClose}>{t("rn.notNow")}</Btn></>}>
      <TextBox label={t("rn.whatChanges")} rows={3} maxLength={4000} value={body} error={tried && body.trim() === "" ? t("rn.errNotice") : null} onChange={(e) => setBody(e.target.value)} />
      <div className="rn-pair">
        <TextField label={t("rn.from")} type="date" min={first} value={from} hint={t("rn.thirtyDays")} error={tried && early ? t("rn.errEarly", { day: f.dayYear(first) }) : null} onChange={(e) => setFrom(e.target.value)} />
        <div className="fld"><span className="b">{t("rn.leaveUntil")}</span><p className="b" style={{ minHeight: 48, display: "flex", alignItems: "center" }}>{/^\d{4}-\d{2}-\d{2}$/.test(from) ? f.dayYear(addDays(from, 30)) : ""}</p></div>
      </div>
      <p>{t("rn.unusedBack")}</p>
      <p>{t("rn.changeWaits")}</p>
      <p><Tag draft>{t("rn.draftText")}</Tag></p>
      {save.failed}
    </Sheet>
  );
}

/** What becomes of the price for the people who have the level already. */
export function AskPrice({ port, levelId, name, onClose }: { port: TeamPort; levelId: string; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const people = usePeople();
  const save = useSave();
  const [done, setDone] = useState<string[] | null>(null);
  return (
    <Sheet title={t("rn.whoHasNow", { name })} onClose={onClose}>
      {done !== null ? (
        <>
          {done.map((line) => <p key={line} style={{ fontSize: 18 }}>{line}</p>)}
          <div className="row"><Btn kind="primary" large onClick={onClose}>{t("rn.done")}</Btn></div>
        </>
      ) : (
        <Read read={async () => { const now = await readLevels(port); const line = now.levels.find((l) => l.id === levelId)!; return { line, step: await priceStep(port, line, now.settings) }; }}>
          {({ line, step }) => {
            const price = f.money(line.price);
            const n = people(step.ids.length);
            const press = () => void save.run(() => movePrices(port, step.ids), (r) => setDone([
              ...(r.asked > 0 ? [t(r.asked === 1 ? "rn.wereAskedOne" : "rn.wereAsked", { people: people(r.asked) })] : []), ...(r.moved > 0 ? [t(r.moved === 1 ? "rn.wereMovedOne" : "rn.wereMoved", { people: people(r.moved) })] : []),
              ...(r.same > 0 ? [t(r.same === 1 ? "rn.paySameOne" : "rn.paySame", { people: people(r.same) })] : []), ...(r.failed > 0 ? [t(r.failed === 1 ? "rn.notReachedOne" : "rn.notReached", { people: people(r.failed) })] : []),
            ]));
            return (
              <>
                {step.open > 0 ? <p>{t(step.open === 1 ? "rn.askedOpenOne" : "rn.askedOpen", { people: people(step.open), price })}</p> : null}
                {step.agreed > 0 ? <p>{t(step.agreed === 1 ? "rn.agreedOne" : "rn.agreed", { people: people(step.agreed), price })}</p> : null}
                {step.step === "none" ? <p style={{ fontSize: 18 }}>{t("rn.nobodyToAsk", { price })}</p> : null}
                {step.step === "ask" ? <p style={{ fontSize: 18 }}>{t(step.ids.length === 1 ? "rn.askSaysOne" : "rn.askSays", { people: n, price })}</p> : null}
                {step.step === "move" ? <p style={{ fontSize: 18 }}>{t(step.ids.length === 1 ? "rn.moveSaysOne" : "rn.moveSays", { people: n, price })}</p> : null}
                {step.step === "switch" ? <><p style={{ fontSize: 18 }}>{t("rn.switchSays", { price })}</p><p><a href="/studio/payments?tab=memberships" target="_top">{t("rn.toPayments")}</a></p></> : null}
                {save.failed}
                <div className="row wrap">
                  {step.step === "ask" || step.step === "move" ? <Btn kind="primary" large busy={save.busy} onClick={press}>{t(step.step === "ask" ? (step.ids.length === 1 ? "rn.askThemOne" : "rn.askThem") : step.ids.length === 1 ? "rn.moveThemOne" : "rn.moveThem", { n: step.ids.length })}</Btn> : null}
                  <Btn large onClick={onClose}>{t(step.step === "none" || step.step === "switch" ? "common.close" : "rn.letThemKeep")}</Btn>
                </div>
              </>
            );
          }}
        </Read>
      )}
    </Sheet>
  );
}
