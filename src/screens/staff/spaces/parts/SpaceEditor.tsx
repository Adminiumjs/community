/**
 * One space, and the promise of the app: who can see it, in number and by an example, while it is being changed. Before a save
 * that lets more people in or shuts some out, the page says who that is and what happens to what stands in it already.
 */
import { useId, useState, type ReactNode } from "react";

import { teamHref } from "../../../../app/address.ts";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Note } from "../../../../components/States.tsx";
import { Btn, Check, Go, Radio, SelectField, Switch, TextField } from "../../../../components/ui.tsx";
import { whoMoves, whoSees, type Moved } from "../../../../data/run/crowd.ts";
import { draftOf, KINDS, levelMoves, makeSpace, moveSpace, NEW_SPACE, putOnList, readInside, rulesWith, sameSpace, saveSpace, setOpen, spaceProblem, takeOffList, type Kind, type Listed, type SpaceDraft, type SpaceLine, type SpacesNow } from "../../../../data/run/spaces.ts";
import { firstName, mayAnswer, mayPost, sees, type Someone } from "../../../../data/run/who.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { Face } from "../../../../staff/Face.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { goTeam, tell } from "../../../../staff/state.ts";
import { Ask, PickPerson, PictureField, Read, useCounted, useNames, usePeople, useSave } from "../../settings/parts/shared.tsx";

/** More places than people fill: said from this many on. */
const MANY_SPACES = 7;

export function SpaceEditor({ port, now, line }: { port: TeamPort; now: SpacesNow; line: SpaceLine | null }) {
  const { t } = useI18n();
  const people = usePeople();
  const counted = useCounted();
  const names = useNames();
  const radios = useId();
  const [draft, setDraft] = useState<SpaceDraft>(line === null ? NEW_SPACE : draftOf(line));
  const [tried, setTried] = useState(false);
  const [sheet, setSheet] = useState<"close" | "helper" | "invite" | "preview" | "save" | { off: Listed } | null>(null);
  const save = useSave();
  const put = (part: Partial<SpaceDraft>) => setDraft((d) => ({ ...d, ...part }));
  const mayLevels = port.me().can("level_spaces", "create") && port.me().can("level_spaces", "delete");
  const members = line?.kind === "members";

  const open = line?.rules.open ?? false;
  const before = line?.rules ?? null;
  const after = rulesWith(draft, line?.id ?? null, true);
  const seen = whoSees(now.crowd, after);
  const moves = before === null || !open ? { gain: NOBODY, lose: NOBODY } : whoMoves(now.crowd, before, { ...after, open });
  const problem = tried ? spaceProblem(draft) : null;
  const { add, drop } = levelMoves(line?.rules.levels ?? [], draft);
  /** Levels somebody pays for that would no longer open it. Everybody sees a space that is open to all, so there nothing is lost. */
  const sold = draft.access === "all" ? [] : now.levels.filter((l) => drop.includes(l.id) && l.bound > 0 && !l.told);
  const choices = now.levels.filter((l) => l.active || draft.levels.includes(l.id));
  const paid = now.levels.filter((l) => line !== null && line.rules.levels.includes(l.id) && l.bound > 0);
  const listed = line?.list ?? [];
  const name = (p: Pick<Someone, "name">) => (p.name === null ? t("rn.noName") : firstName(p.name));
  /** Up to four by name; of more, three and how many others. Whoever is only counted is one of the others. */
  const some = ({ n, some: list }: Moved) => (n <= 4 && list.length === n ? names(list.map(name)) : list.length === 0 ? people(n) : t("rn.namesMore", { names: list.slice(0, 3).map(name).join(", "), n: n - Math.min(3, list.length) }));
  const pickLevel = (id: string, on: boolean) => put({ levels: on ? [...draft.levels, id] : draft.levels.filter((l) => l !== id) });
  const pickKind = (kind: Kind) => put({ kind, ...(kind === "talk" || kind === "questions" ? { posts: true } : { posts: false }) });

  const store = (opens: boolean) => {
    void save.run(
      async () => {
        if (line === null) return makeSpace(port, draft, opens, Math.max(0, ...now.spaces.filter((s) => s.kind !== "members").map((s) => s.position)) + 1);
        await saveSpace(port, line, draft);
        if (opens && !open) await setOpen(port, line.id, true);
        return line.id;
      },
      (id) => {
        put({ picture: undefined });
        setTried(false);
        setSheet(null);
        tell(t(opens && !open ? "rn.spaceOpened" : "rn.saved"));
        if (line === null) goTeam("space", id);
      },
    );
  };
  const press = (opens: boolean) => {
    setTried(true);
    if (spaceProblem(draft) !== null || sold.length > 0) return;
    if (open && moves.gain.n + moves.lose.n > 0) setSheet("save");
    else store(opens);
  };

  const writes = members ? null : !draft.posts && !draft.answers ? t("rn.theyRead") : draft.posts && draft.answers ? t("rn.theyWrite") : draft.posts ? t("rn.theyPost") : t("rn.theyAnswer");
  const { paused, example } = seen;
  const answer = (
    <section className="yellow rn-who col" style={{ gap: 6 }} aria-live="polite" aria-label={t("rn.whoSees")}>
      <h3>{(draft.access === "invited" && line === null) || now.crowd.n === 0 ? t("rn.nobodyYet") : `${people(seen.see)}.`}</h3>
      {draft.access === "invited" && line === null ? <p>{t("rn.inviteAfter")}</p> : example !== null ? <p>{t("rn.forExample", { name: name(example) })}</p> : seen.not > 0 ? <p>{t(seen.not === 1 ? "rn.oneCannot" : "rn.othersCannot", { n: seen.not })}</p> : <p>{t(now.crowd.n === 0 ? "rn.nobodyJoined" : "rn.everybodyWhoJoined")}</p>}
      {writes === null ? null : <p>{writes}</p>}
      {paused > 0 ? <p>{t(paused === 1 ? "rn.onePaused" : "rn.somePaused", { n: paused })}</p> : null}
      {line !== null && !open ? <p className="b">{t("rn.onceOpen")}</p> : null}
    </section>
  );

  return (
    <section className="col" style={{ gap: 22 }} aria-label={line?.name ?? t("rn.aNewSpace")}>
      <div className="row between wrap" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 32 }}>{line?.name ?? t("rn.aNewSpace")}</h2>
        {line === null || !open || members || line.kind === "library" || line.kind === "events" ? null : <Go href={teamHref("write", line.id)} onGo={() => goTeam("write", line.id)} className="b">{t("rn.writeHere")}</Go>}
      </div>
      {line === null && now.spaces.filter((s) => s.rules.open && s.kind !== "members").length >= MANY_SPACES ? <Note title={t("rn.manySpaces", { n: now.spaces.filter((s) => s.rules.open && s.kind !== "members").length, people: people(now.crowd.n) })}>{t("rn.manySpacesSub")}</Note> : null}
      <div className="rn-pair" style={members ? { gridTemplateColumns: "1fr" } : undefined}>
        <TextField label={t("rn.name")} maxLength={60} value={draft.name} error={problem === "name" ? t("rn.errName") : null} onChange={(e) => put({ name: e.target.value })} />
        {members ? null : <SelectField label={t("rn.kind")} value={draft.kind} onPick={(v) => pickKind(v as Kind)} options={KINDS.map((k) => ({ value: k, label: t(`rn.kind.${k as Exclude<Kind, "members">}`) }))} hint={t(`rn.kindSub.${draft.kind as Exclude<Kind, "members">}`)} />}
      </div>
      <TextField label={t("rn.oneLine")} maxLength={300} value={draft.about} onChange={(e) => put({ about: e.target.value })} />
      {members ? (
        <Note title={t("rn.membersSpace")}>{t("rn.membersSpaceSub")}</Note>
      ) : (
        <>
          <PictureField port={port} table="spaces" column="picture" label={t("rn.picture")} hint={t("rn.pictureOptional")} value={draft.picture === undefined ? (line?.picture ?? null) : draft.picture} onPick={(picture) => put({ picture })} />
          <fieldset className="rn-set">
            <legend>{t("rn.whoMaySee")}</legend>
            <Radio name={`${radios}-see`} checked={draft.access === "all"} disabled={!mayLevels && (line?.rules.levels.length ?? 0) > 0} onChange={() => put({ access: "all" })} label={t("rn.everybody")} />
            <Radio name={`${radios}-see`} checked={draft.access === "levels"} disabled={(!mayLevels && draft.access !== "levels") || choices.length === 0} onChange={() => put({ access: "levels", levels: draft.levels.length > 0 ? draft.levels : (line?.rules.levels ?? choices.map((l) => l.id)) })} label={draft.access === "levels" && draft.levels.length > 0 ? t("rn.peopleOn", { levels: names([...new Set(choices.filter((l) => draft.levels.includes(l.id)).map((l) => l.name))], true) }) : t("rn.peopleOnLevel")} />
            {draft.access === "levels" ? (
              <div style={{ paddingInlineStart: 36 }}>
                {choices.map((l) => <Check key={l.id} checked={draft.levels.includes(l.id)} disabled={!mayLevels} onChange={(on) => pickLevel(l.id, on)} label={l.period === "year" ? t("rn.byTheYear", { name: l.name }) : l.onShop ? l.name : t("rn.notOnSale", { name: l.name })} />)}
                {problem === "levels" ? <p className="s b danger" role="alert">{t("rn.errLevels")}</p> : null}
              </div>
            ) : null}
            <Radio name={`${radios}-see`} checked={draft.access === "invited"} disabled={!mayLevels && (line?.rules.levels.length ?? 0) > 0} onChange={() => put({ access: "invited" })} label={t("rn.peopleInvited")} />
            {choices.length === 0 ? <p className="s mu">{t("rn.noLevelYet")} {mayLevels ? <Go href={teamHref("level", "new")} onGo={() => goTeam("level", "new")}>{t("rn.makeLevel")}</Go> : null}</p> : null}
            {!mayLevels ? <p className="s mu">{t("rn.ownerLevels")}</p> : null}
          </fieldset>
          {sold.length > 0 ? (
            <Note tone="warn" icon="scale" title={counted(sold.reduce((n, l) => n + l.bound, 0), "rn.soldTitle", { levels: names(sold.map((l) => l.name), true) })} action={<Btn onClick={() => goTeam("level", sold[0]!.id)}>{t("rn.toLevel", { name: sold[0]!.name })}</Btn>}>{t("rn.soldSub")}</Note>
          ) : null}
        </>
      )}
      {answer}
      {open && draft.access === "all" && !now.freeJoining && !members ? <p className="s mu">{t("rn.freeOffHere")}</p> : null}
      {members ? null : (
        <>
          {draft.kind === "library" || draft.kind === "events" ? null : (
            <fieldset className="rn-set">
              <legend>{t("rn.whoMayStart")}</legend>
              <Radio name={`${radios}-start`} checked={draft.posts} onChange={() => put({ posts: true })} label={t("rn.everybodyWhoSees")} />
              <Radio name={`${radios}-start`} checked={!draft.posts} onChange={() => put({ posts: false })} label={t("rn.onlyTheTeam")} />
            </fieldset>
          )}
          <div>
            <Switch checked={draft.answers} onChange={(answers) => put({ answers })} label={t("rn.mayAnswer")} />
            <Switch checked={draft.onShop} onChange={(onShop) => put({ onShop })} label={t("rn.visitorsName")} sub={t("rn.visitorsNameSub")} />
          </div>
          {draft.kind === "events" ? <TextField label={t("rn.reminder")} inputMode="numeric" value={draft.reminder} hint={t("rn.reminderHint")} error={problem === "reminder" ? t("rn.errReminder") : null} onChange={(e) => put({ reminder: e.target.value })} /> : null}
        </>
      )}
      {line === null || members ? null : (
        <>
          {draft.access === "invited" || listed.some((l) => !l.helper) ? (
            <Section title={t("rn.onItsList")}>
              {listed.filter((l) => !l.helper).map((l) => <Person key={l.rowId} port={port} person={l.person} onRemove={() => setSheet({ off: l })}>{l.person.name ?? t("rn.noName")}</Person>)}
              <Btn icon="plus" className="start" onClick={() => setSheet("invite")}>{t("rn.inviteSomebody")}</Btn>
            </Section>
          ) : null}
          <Section title={t("rn.helpers")}>
            {listed.filter((l) => l.helper).map((l) => <Person key={l.rowId} port={port} person={l.person} onRemove={() => setSheet({ off: l })}>{t("rn.canHide", { name: name(l.person) })}</Person>)}
            <Btn icon="plus" className="start" onClick={() => setSheet("helper")}>{t("rn.nameHelper")}</Btn>
          </Section>
          <div className="row wrap">
            <span className="b grow">{t("rn.place", { n: now.spaces.indexOf(line) + 1, of: now.spaces.length })}</span>
            <Btn disabled={now.spaces[0] === line || save.busy} onClick={() => void save.run(() => moveSpace(port, now.spaces, line.id, -1))}>{t("rn.up")}</Btn>
            <Btn disabled={now.spaces.at(-1) === line || save.busy} onClick={() => void save.run(() => moveSpace(port, now.spaces, line.id, 1))}>{t("rn.down")}</Btn>
          </div>
        </>
      )}
      {save.failed}
      <div className="rn-foot">
        {line === null ? (
          <>
            <Btn kind="primary" busy={save.busy} onClick={() => press(true)}>{t("rn.openSpace")}</Btn>
            <Btn disabled={save.busy} onClick={() => press(false)}>{t("rn.keepDraft")}</Btn>
          </>
        ) : (
          <>
            {open ? null : <Btn kind="primary" busy={save.busy} onClick={() => press(true)}>{t("rn.openSpace")}</Btn>}
            <Btn kind={open ? "primary" : "plain"} busy={save.busy} disabled={sameSpace(line, draft)} onClick={() => press(open)}>{t("rn.save")}</Btn>
            <Btn onClick={() => setSheet("preview")}>{example === null ? t("rn.preview") : t("rn.previewAs", { name: name(example) })}</Btn>
            <span className="grow" />
            {open && !members ? <Btn kind="quiet" className="danger" onClick={() => setSheet("close")}>{t("rn.closeSpace")}</Btn> : null}
          </>
        )}
      </div>

      {sheet === "save" && line !== null ? (
        <Ask title={t("rn.saveNamed", { name: line.name })} label={t("rn.save")} busy={save.busy} failed={save.failed} onDo={() => store(open)} onClose={() => setSheet(null)}>
          <Read read={() => readInside(port, line.id)}>
            {(inside) => (
              <>
                {moves.gain.n > 0 ? <p>{counted(moves.gain.n, inside.posts === 0 ? "rn.gainEmpty" : inside.posts === 1 ? "rn.gainOne" : "rn.gain", { names: some(moves.gain), n: inside.posts })}</p> : null}
                {moves.lose.n > 0 ? <p>{counted(moves.lose.n, "rn.lose", { names: some(moves.lose) })}</p> : null}
                {drop.length > 0 && draft.access === "all" && paid.length > 0 ? <p>{t("rn.nowFree", { levels: names(paid.map((l) => l.name)) })}</p> : null}
                {add.length > 0 ? <p>{t("rn.levelsOpen", { levels: names(now.levels.filter((l) => add.includes(l.id)).map((l) => l.name)) })}</p> : null}
              </>
            )}
          </Read>
        </Ask>
      ) : null}
      {sheet === "close" && line !== null ? (
        <Ask danger title={t("rn.closeNamed", { name: line.name })} label={t("rn.closeIt", { name: line.name })} stay={t("rn.leaveOpen")} busy={save.busy} failed={save.failed} onDo={() => void save.run(() => setOpen(port, line.id, false), () => { setSheet(null); tell(t("rn.spaceClosed", { name: line.name })); })} onClose={() => setSheet(null)}>
          <Read read={() => readInside(port, line.id)}>
            {(inside) => (
              <>
                <p>{t(inside.posts + inside.things === 0 ? "rn.closeEmpty" : inside.things === 0 ? (inside.posts === 1 ? "rn.closeOnePost" : "rn.closePosts") : "rn.closeThings", { n: inside.posts, things: inside.things })}</p>
                {inside.events > 0 ? <p>{t(inside.events === 1 ? "rn.closeOneEvent" : "rn.closeEvents", { n: inside.events })}</p> : null}
                {paid.length > 0 ? <Note tone="warn" icon="scale">{counted(paid.reduce((n, l) => n + l.bound, 0), "rn.closePaid", { levels: names(paid.map((l) => l.name), true) })}</Note> : null}
              </>
            )}
          </Read>
        </Ask>
      ) : null}
      {(sheet === "helper" || sheet === "invite") && line !== null ? (
        <Sheet title={t(sheet === "helper" ? "rn.nameHelper" : "rn.inviteSomebody")} onClose={() => setSheet(null)}>
          <p>{t(sheet === "helper" ? "rn.helperSub" : "rn.inviteSub", { name: line.name })}</p>
          {save.failed}
          <PickPerson port={port} skip={(id) => listed.some((l) => l.person.id === id && (sheet !== "helper" || l.helper)) || (sheet === "helper" && now.crowd.known.some((p) => p.id === id && p.state === "paused"))} onPick={(p) => void save.run(() => putOnList(port, line.id, p.id, sheet === "helper" ? "helper" : "member"), () => { setSheet(null); tell(t(sheet === "helper" ? "rn.isHelper" : "rn.isInvited", { name: name(p) })); })} />
        </Sheet>
      ) : null}
      {typeof sheet === "object" && sheet !== null && line !== null ? <Off port={port} line={line} off={sheet.off} name={name(sheet.off.person)} onClose={() => setSheet(null)} /> : null}
      {sheet === "preview" ? <Preview now={now} line={line} draft={draft} first={example ?? now.crowd.known[0] ?? null} onClose={() => setSheet(null)} /> : null}
    </section>
  );
}

const NOBODY: Moved = { n: 0, some: [] };
const Section = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <div className="col" style={{ gap: 8 }}>
    <h3 className="b" style={{ fontSize: 16, fontFamily: "var(--font-text)", letterSpacing: 0 }}>{title}</h3>
    {children}
  </div>
);
function Person({ port, person, children, onRemove }: { port: TeamPort; person: Someone; children: ReactNode; onRemove: () => void }) {
  const { t } = useI18n();
  return (
    <div className="row">
      <Face port={port} name={person.name} personId={person.id} size={40} />
      <p className="grow">{children}</p>
      <Btn kind="quiet" aria-label={t("rn.removeNamed", { name: person.name ?? t("rn.noName") })} onClick={onRemove}>{t("rn.remove")}</Btn>
    </div>
  );
}
/** Off the list: a helper of an invited space may stay on it as somebody who only reads and writes. */
function Off({ port, line, off, name, onClose }: { port: TeamPort; line: SpaceLine; off: Listed; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const still = sees({ ...off.person, lists: off.person.lists.filter((l) => l !== line.id) }, line.rules);
  const done = () => {
    onClose();
    tell(t(off.helper ? "rn.noHelper" : "rn.offList", { name }));
  };
  return (
    <Sheet
      title={t(off.helper ? "rn.helperOff" : "rn.listOff", { name })}
      onClose={onClose}
      foot={
        <>
          {off.helper && !still ? <Btn kind="primary" large busy={save.busy} onClick={() => void save.run(() => putOnList(port, line.id, off.person.id, "member"), done)}>{t("rn.staysMember")}</Btn> : null}
          <Btn kind={off.helper && !still ? "danger" : "primary"} large busy={save.busy} onClick={() => void save.run(() => takeOffList(port, off.rowId), done)}>{t(still ? "rn.remove" : "rn.removeOut")}</Btn>
          <Btn large onClick={onClose}>{t("rn.leaveIt")}</Btn>
        </>
      }
    >
      <p style={{ fontSize: 18 }}>{t(still ? "rn.stillSees" : "rn.seesNoMore", { name, space: line.name })}</p>
      {save.failed}
    </Sheet>
  );
}
/** Every space, as one person has it with this draft: what they see, and what they may do there. */
function Preview({ now, line, draft, first, onClose }: { now: SpacesNow; line: SpaceLine | null; draft: SpaceDraft; first: Someone | null; onClose: () => void }) {
  const { t } = useI18n();
  const [who, setWho] = useState(first?.id ?? "");
  const person = now.crowd.known.find((p) => p.id === who) ?? null;
  return (
    <Sheet title={t("rn.previewTitle")} onClose={onClose}>
      {person === null ? (
        <p>{t("rn.previewNobody")}</p>
      ) : (
        <>
          <SelectField label={t("rn.previewWho")} value={who} onPick={setWho} options={now.crowd.known.map((p) => ({ value: p.id, label: p.name ?? t("rn.noName") }))} />
          <ul>
            {now.spaces.map((s) => {
              const rules = s.id === line?.id && s.kind !== "members" ? rulesWith(draft, s.id, s.rules.open) : s.rules;
              const what = !sees(person, rules) ? "rn.pNot" : mayPost(person, rules) && mayAnswer(person, rules) ? "rn.pAll" : mayPost(person, rules) ? "rn.pPost" : mayAnswer(person, rules) ? "rn.pAnswer" : "rn.pRead";
              return (
                <li key={s.id} className="rn-line row between" style={{ padding: "10px 0" }}>
                  <span className={s.id === line?.id ? "b" : undefined}>{s.name}</span>
                  <span className={what === "rn.pNot" ? "mu" : undefined}>{t(what)}</span>
                </li>
              );
            })}
          </ul>
          <p className="s mu">{t("rn.previewSub")}</p>
        </>
      )}
    </Sheet>
  );
}
