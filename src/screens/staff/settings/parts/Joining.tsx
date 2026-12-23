/** Who gets in: the way, without paying or not, what they are asked, and the links that let somebody in at once. */
import { useState } from "react";

import { teamHref } from "../../../../app/address.ts";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Note } from "../../../../components/States.tsx";
import { Btn, Check, Go, Radio, SelectField, Switch, Tag, TextField } from "../../../../components/ui.tsx";
import { str } from "../../../../data/core/rows.ts";
import { mayApproveByHand } from "../../../../data/core/selling.ts";
import { MOST_QUESTIONS, moveToLevels, readJoining, saveQuestionRow, type JoiningNow, type Question } from "../../../../data/run/settings.ts";
import { endInvitation, inviteAddress, makeInvitation, reachable, type Invitation } from "../../../../data/run/start.ts";
import { readCrowd, without } from "../../../../data/run/crowd.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { Reach } from "../../../../staff/port.ts";
import { goTeam, tell } from "../../../../staff/state.ts";
import { SaveRow, Text, useForm, Yes, type PartProps } from "./form.tsx";
import { Ask, Read, useCounted, useNames, usePeople, useSave } from "./shared.tsx";

export const JoiningPart = (props: PartProps) => <Read read={() => Promise.all([readJoining(props.port), readCrowd(props.port), props.port.reach()])}>{([now, crowd, reach]) => <Joining {...props} now={now} links={reachable(reach) ? reach : null} without={without(crowd)} />}</Read>;

type Links = (Reach & { address: string }) | null;
const WAYS = ["open", "approval", "invitation"] as const;
function Joining({ now, links, without, ...props }: PartProps & { now: JoiningNow; /** Null: a link would lead nowhere yet. */ links: Links; /** People who are in without a level. */ without: number }) {
  const { t } = useI18n();
  const people = usePeople();
  const form = useForm(props, ["joining", "free_joining", "answers_days", "keep_signed_in_days", "idle_days"]);
  const [close, setClose] = useState(false);
  const byHand = mayApproveByHand(now.levels);
  const freeOff = form.patch["free_joining"] === false;
  return (
    <div className="rn-two">
      <div className="rn-form">
        <fieldset className="rn-set">
          <legend>{t("rn.whoMayJoin")}</legend>
          {WAYS.map((w) => <Radio key={w} name="joining" checked={form.draft["joining"] === w} disabled={w === "approval" && !byHand && form.draft["joining"] !== "approval"} onChange={() => form.put("joining", w)} label={t(`rn.way.${w}`)} sub={w === "approval" && !byHand ? t("rn.byHandLater") : t(`rn.waySub.${w}`)} />)}
        </fieldset>
        {form.patch["joining"] !== undefined ? <Note>{t("rn.joinFromNow")}{now.waiting > 0 && form.draft["joining"] !== "approval" ? ` ${t(now.waiting === 1 ? "rn.stillOneWaits" : "rn.stillWait", { people: people(now.waiting) })}` : null}</Note> : null}
        <Yes form={form} column="free_joining" label={t("rn.freeJoining")} sub={t("rn.freeJoiningSub")} />
        {freeOff && now.levels.length === 0 ? <Note tone="warn" action={<Go className="btn" href={teamHref("level", "new")} onGo={() => goTeam("level", "new")}>{t("rn.makeLevel")}</Go>}>{t("rn.freeOffNoLevel")}</Note> : null}
        <h2 className="h3">{t("rn.keeping")}</h2>
        <Text form={form} column="answers_days" label={t("rn.answersDays")} hint={t("rn.answersDaysHint")} />
        <div className="rn-pair">
          <Text form={form} column="keep_signed_in_days" label={t("rn.keepIn")} hint={t("rn.keepInHint")} />
          <Text form={form} column="idle_days" label={t("rn.idle")} hint={t("rn.idleHint")} />
        </div>
        <SaveRow form={form} onSave={() => (freeOff && now.spacesForAll.length > 0 && now.levels.length > 0 ? setClose(true) : form.save())} />
      </div>
      <div className="rn-stack">
        <Questions {...props} now={now} />
        <Invitations {...props} now={now} links={links} />
      </div>
      {close ? <FreeOff {...props} now={now} without={without} busy={form.busy} onClose={() => setClose(false)} onOff={() => form.save({}, () => setClose(false))} /> : null}
    </div>
  );
}

/** Without free joining the open spaces are still open to whoever is in already: that is said, and can be changed at once. */
function FreeOff({ port, now, without, busy, onClose, onOff }: PartProps & { now: JoiningNow; without: number; busy: boolean; onClose: () => void; onOff: () => void }) {
  const { t } = useI18n();
  const counted = useCounted();
  const names = useNames();
  const save = useSave();
  const [spaces, setSpaces] = useState<string[]>(now.spacesForAll.map((s) => s.id));
  const [levels, setLevels] = useState<string[]>(now.levels.map((l) => String(l["id"])));
  const flip = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id));
  const n = now.spacesForAll.length;
  return (
    <Sheet title={t("rn.freeOffTitle")} onClose={onClose} foot={
      <>
        <Btn kind="primary" large busy={save.busy || busy} disabled={spaces.length === 0 || levels.length === 0} onClick={() => void save.run(() => moveToLevels(port, now, spaces, levels), onOff)}>{t("rn.moveSpaces", { n: spaces.length })}</Btn>
        <Btn large busy={busy} onClick={onOff}>{t("rn.leaveAllOpen")}</Btn>
      </>
    }>
      <p style={{ fontSize: 18 }}>{counted(without, n === 1 ? "rn.freeOffOne" : "rn.freeOffSays", { n, names: names(now.spacesForAll.map((s) => s.name)) })}</p>
      <fieldset className="rn-set"><legend>{t("rn.whichMove")}</legend>{now.spacesForAll.map((s) => <Check key={s.id} checked={spaces.includes(s.id)} onChange={(on) => setSpaces((l) => flip(l, s.id, on))} label={s.name} />)}</fieldset>
      <fieldset className="rn-set"><legend>{t("rn.onlyFor")}</legend>{now.levels.map((l) => <Check key={String(l["id"])} checked={levels.includes(String(l["id"]))} onChange={(on) => setLevels((x) => flip(x, String(l["id"]), on))} label={l["period"] === "year" ? t("rn.byTheYear", { name: str(l["name"]) ?? "" }) : (str(l["name"]) ?? "")} />)}</fieldset>
      {without > 0 ? <p>{counted(without, "rn.thenShut")}</p> : null}
      {save.failed}
    </Sheet>
  );
}

function Questions({ port, now }: PartProps & { now: JoiningNow }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<Question | "new" | null>(null);
  const asked = now.questions.filter((q) => q.active);
  const rest = now.questions.filter((q) => !q.active);
  const save = useSave();
  const row = (q: Question) => (
    <li key={q.id} className="rn-line row" style={{ padding: "12px 0" }}>
      <div className="grow"><p dir="auto">{q.question}</p><p className="s mu">{t(!q.active ? "rn.notAsked" : q.required ? "rn.mustAnswer" : "rn.mayAnswerQ")}</p></div>
      <Btn kind="quiet" aria-label={t("rn.changeNamed", { name: q.question })} onClick={() => setOpen(q)}>{t("rn.change")}</Btn>
    </li>
  );
  return (
    <section className="col">
      <h2 className="h2">{t("rn.questions")}</h2>
      <p className="mu">{t("rn.questionsSub")}</p>
      <ul>{asked.map(row)}{rest.map(row)}</ul>
      {asked.length >= MOST_QUESTIONS ? <p className="s mu">{t("rn.fiveMost", { n: MOST_QUESTIONS })}</p> : <Btn icon="plus" className="start" onClick={() => setOpen("new")}>{t("rn.addQuestion")}</Btn>}
      {save.failed}
      {open === null ? null : <QuestionForm key={open === "new" ? "new" : open.id} q={open === "new" ? null : open} full={asked.length >= MOST_QUESTIONS} busy={save.busy} onClose={() => setOpen(null)} onSave={(q) => void save.run(() => saveQuestionRow(port, { ...q, ...(open === "new" ? { position: Math.max(0, ...now.questions.map((x) => x.position)) + 1 } : {}) }), () => { setOpen(null); tell(t("rn.saved")); })} />}
    </section>
  );
}
function QuestionForm({ q, full, busy, onClose, onSave }: { q: Question | null; full: boolean; busy: boolean; onClose: () => void; onSave: (q: Omit<Question, "id" | "position"> & { id: string | null }) => void }) {
  const { t } = useI18n();
  const [words, setWords] = useState(q?.question ?? "");
  const [required, setRequired] = useState(q?.required ?? false);
  const [active, setActive] = useState(q?.active ?? true);
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (words.trim() !== "") onSave({ id: q?.id ?? null, question: words, required, active });
  };
  return (
    <Sheet title={t(q === null ? "rn.addQuestion" : "rn.changeQuestion")} onClose={onClose} foot={<Btn kind="primary" large busy={busy} onClick={press}>{t("rn.save")}</Btn>}>
      <TextField label={t("rn.theQuestion")} maxLength={300} value={words} hint={t("rn.questionHint")} error={tried && words.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setWords(e.target.value)} />
      <Switch checked={required} onChange={setRequired} label={t("rn.required")} sub={t("rn.requiredSub")} />
      {q === null ? null : <Switch checked={active} disabled={!q.active && full} onChange={setActive} label={t("rn.isAsked")} sub={t("rn.isAskedSub")} />}
    </Sheet>
  );
}

function Invitations({ port, now, links }: PartProps & { now: JoiningNow; links: Links }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState<Invitation | null>(null);
  const address = (code: string) => (links === null ? "" : inviteAddress(code, teamHref("today"), window.location.origin, links));
  const copy = (code: string) => void navigator.clipboard.writeText(address(code)).then(() => tell(t("rn.copied")), () => tell(t("rn.copyByHand")));
  const level = (id: string | null) => (id === null ? null : str(now.levels.find((l) => String(l["id"]) === id)?.["name"]));
  return (
    <section className="col">
      <h2 className="h2">{t("rn.links")}</h2>
      <p className="mu">{t("rn.linksSub")}</p>
      {links === null ? <Note tone="warn" action={<Go className="btn" href={teamHref("start")} onGo={() => goTeam("start")}>{t("rn.startList")}</Go>}>{t("rn.linksLater")}</Note> : null}
      <ul>
        {now.invitations.map((i) => (
          <li key={i.id} className="rn-line col" style={{ padding: "12px 0", gap: 6 }}>
            <p className="row between wrap"><b className="b" dir="auto">{i.label}</b>{i.works ? null : <Tag>{t("rn.over")}</Tag>}</p>
            {i.works && links !== null ? <p className="s" dir="ltr" style={{ overflowWrap: "anywhere" }}>{address(i.code)}</p> : null}
            <p className="s mu">{[t(i.used === 0 ? "rn.usedNone" : i.used === 1 ? "rn.usedOnce" : "rn.used", { n: i.used }), ...(i.most === null ? [] : [t("rn.atMost", { n: i.most })]), ...(i.endsOn === null ? [] : [t("rn.until", { day: f.dayYear(i.endsOn) })]), ...(level(i.levelId) === null ? [] : [t("rn.suggests", { level: level(i.levelId)! })])].join(" ")}</p>
            <div className="row wrap" style={{ gap: 6 }}>
              {i.works ? <>{links === null ? null : <Btn icon="copy" onClick={() => copy(i.code)}>{t("rn.copyLink")}</Btn>}<Btn kind="quiet" onClick={() => setOff(i)}>{t("rn.switchOff")}</Btn></> : i.over ? <Btn busy={save.busy} onClick={() => void save.run(() => endInvitation(port, i.id, false))}>{t("rn.switchOn")}</Btn> : null}
            </div>
          </li>
        ))}
      </ul>
      <Btn icon="plus" className="start" onClick={() => setOpen(true)}>{t("rn.newLink")}</Btn>
      {off === null && !open ? save.failed : null}
      {off === null ? null : <Ask danger title={t("rn.offTitle", { name: off.label })} label={t("rn.switchOff")} busy={save.busy} failed={save.failed} onClose={() => setOff(null)} onDo={() => void save.run(() => endInvitation(port, off.id), () => setOff(null))}><p>{t("rn.offLinkSays")}</p></Ask>}
      {open ? <LinkForm now={now} busy={save.busy} onClose={() => setOpen(false)} onMake={(d) => void save.run(() => makeInvitation(port, d), () => { setOpen(false); tell(t("rn.linkMade")); })} /> : null}
    </section>
  );
}
function LinkForm({ now, busy, onClose, onMake }: { now: JoiningNow; busy: boolean; onClose: () => void; onMake: (d: { label: string; levelId: string | null; most: string; endsOn: string }) => void }) {
  const { t } = useI18n();
  const [d, setD] = useState({ label: "", levelId: "", most: "", endsOn: "" });
  const [tried, setTried] = useState(false);
  const mostWrong = d.most.trim() !== "" && !(/^\d+$/.test(d.most.trim()) && Number(d.most) >= 1 && Number(d.most) <= 10_000);
  const press = () => {
    setTried(true);
    if (d.label.trim() !== "" && !mostWrong) onMake({ ...d, levelId: d.levelId === "" ? null : d.levelId });
  };
  return (
    <Sheet title={t("rn.newLink")} onClose={onClose} foot={<Btn kind="primary" large busy={busy} onClick={press}>{t("rn.makeLink")}</Btn>}>
      <TextField label={t("rn.linkFor")} maxLength={80} value={d.label} hint={t("rn.linkForHint")} error={tried && d.label.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setD({ ...d, label: e.target.value })} />
      <div className="rn-pair">
        <TextField label={t("rn.linkMost")} aside={t("rn.optional")} inputMode="numeric" value={d.most} error={tried && mostWrong ? t("rn.errRange", { min: 1, max: 10_000 }) : null} onChange={(e) => setD({ ...d, most: e.target.value })} />
        <TextField label={t("rn.linkUntil")} aside={t("rn.optional")} type="date" value={d.endsOn} onChange={(e) => setD({ ...d, endsOn: e.target.value })} />
      </div>
      {now.levels.length === 0 ? null : <SelectField label={t("rn.linkLevel")} value={d.levelId} onPick={(levelId) => setD({ ...d, levelId })} hint={t("rn.linkLevelHint")} options={[{ value: "", label: t("rn.noLevel") }, ...now.levels.map((l) => ({ value: String(l["id"]), label: l["period"] === "year" ? t("rn.byTheYear", { name: str(l["name"]) ?? "" }) : (str(l["name"]) ?? "") }))]} />}
    </Sheet>
  );
}
