/** What the pages of running a community share: reading with its honest states, saving once, a picture to choose, a list of people. */
import "./run.css";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Loading, Note, Offline } from "../../../../components/States.tsx";
import { Btn, Find, Icon } from "../../../../components/ui.tsx";
import { findPeople } from "../../../../data/run/crowd.ts";
import { smaller } from "../../../../data/talk/smaller.ts";
import { PICTURE_BYTES, pictureProblem, PICTURE_TYPES } from "../../../../data/talk/upload.ts";
import type { MessageKey } from "../../../../i18n/en.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { Face } from "../../../../staff/Face.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { changed, useTeam } from "../../../../staff/state.ts";
import { useAsync } from "../../../../state/useAsync.ts";

/** Reads for a page, and again after every write; while it cannot, the page says so and offers to try again. */
export function Read<T>({ read, on = [], children }: { read: () => Promise<T>; on?: readonly unknown[]; children: (value: T) => ReactNode }) {
  const version = useTeam((s) => s.version);
  const held = useAsync(read, [version, ...on]);
  if (held.status === "loading") return <Loading />;
  if (held.status === "error") return <Offline onRetry={held.reload} />;
  return <>{children(held.value)}</>;
}

/** One write at a time: a second press does nothing, and what did not go through says so and keeps the words. */
export function useSave() {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const on = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const run = async <T,>(work: () => Promise<T>, then?: (value: T) => void): Promise<void> => {
    if (on.current) return;
    on.current = true;
    setState("busy");
    try {
      const value = await work();
      on.current = false;
      if (live.current) setState("idle");
      then?.(value);
      changed();
    } catch {
      on.current = false;
      if (live.current) setState("failed");
      // Some of it may have been written: the page shows what stands now.
      changed();
    }
  };
  return { run, busy: state === "busy", failed: state === "failed" ? <Note tone="danger" icon="circle-alert" alert>{t("state.notSent")}</Note> : null };
}

/** A picture behind the team's own sign-in, or nothing while it cannot be shown. */
export function TeamPicture({ port, id }: { port: TeamPort; id: string }) {
  const url = useAsync(() => port.file(id), [id]);
  return url.status === "ready" ? <img src={url.value} alt="" /> : url.status === "error" ? <span className="rn-nopic"><Icon name="image" size={24} /></span> : null;
}
/** Chosen, shown at once, handed in when it is chosen: `onPick` gets the value to save. */
export function PictureField({ port, table, column, label, hint, value, square = false, onPick }: { port: TeamPort; table: string; column: string; label: ReactNode; hint?: ReactNode; value: string | null; square?: boolean; onPick: (value: string | null) => void }) {
  const { t } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed" | "wrong">("idle");
  useEffect(() => () => void (shown !== null && URL.revokeObjectURL(shown)), [shown]);
  const take = async (chosen: File | undefined) => {
    if (chosen === undefined) return;
    if (pictureProblem(chosen) !== null) return setState("wrong");
    setState("busy");
    try {
      const small = await smaller(chosen, 1600);
      if (small.size > PICTURE_BYTES) return setState("wrong");
      onPick(await port.upload(table, column, small, chosen.name));
      setShown(URL.createObjectURL(small));
      setState("idle");
    } catch {
      setState("failed");
    }
  };
  const has = value !== null;
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row wrap" style={{ gap: 16 }}>
        {has || square ? <span className={square ? "rn-pic square" : "rn-pic"}>{!has ? <span className="rn-nopic"><Icon name="image" size={22} /></span> : shown !== null ? <img src={shown} alt="" /> : <TeamPicture port={port} id={value} />}</span> : null}
        <span className="grow" style={{ minWidth: 120 }}><span className="b">{label}</span> {hint === undefined ? null : <span className="mu">{hint}</span>}</span>
        <span className="row" style={{ gap: 4 }}>
          <Btn icon="image" busy={state === "busy"} onClick={() => file.current?.click()}>{t(has ? "rn.change" : "rn.choosePicture")}</Btn>
          {has ? <Btn kind="quiet" onClick={() => { setShown(null); onPick(null); }}>{t("rn.remove")}</Btn> : null}
        </span>
        <input ref={file} type="file" accept={PICTURE_TYPES} hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {state === "failed" || state === "wrong" ? <p className="s b danger" role="alert">{t(state === "wrong" ? "rn.pictureWrong" : "rn.pictureFailed")}</p> : null}
    </div>
  );
}

/** Somebody by name: typed, then chosen from who fits. The server looks, so it holds with some thousand people. */
export function PickPerson({ port, skip, onPick }: { port: TeamPort; /** Who is not offered. */ skip: (id: string) => boolean; onPick: (p: { id: string; name: string | null }) => void }) {
  const { t } = useI18n();
  const [asked, setAsked] = useState("");
  const [typed, setTyped] = useState("");
  // One question for a word, not one for each letter.
  useEffect(() => {
    const wait = setTimeout(() => setTyped(asked), 250);
    return () => clearTimeout(wait);
  }, [asked]);
  const held = useAsync(() => findPeople(port, typed), [typed]);
  const fits = held.status === "ready" ? held.value.people.filter((p) => !skip(p.id)) : [];
  return (
    <div className="col">
      <Find label={t("rn.findPerson")} value={asked} onChange={setAsked} />
      {held.status === "loading" ? <Loading /> : held.status === "error" ? <Offline onRetry={held.reload} /> : (
        <>
          <ul className="rn-people">
            {fits.map((p) => (
              <li key={p.id}><Btn kind="quiet" onClick={() => onPick(p)}><span className="row"><Face port={port} name={p.name} personId={p.id} size={32} />{p.name ?? t("rn.noName")}</span></Btn></li>
            ))}
          </ul>
          {fits.length === 0 ? <p className="mu">{t("rn.nobodyFits")}</p> : null}
          {held.value.more ? <p className="mu s">{t("rn.moreFit")}</p> : null}
        </>
      )}
    </div>
  );
}

export const useNames = () => {
  const { locale } = useI18n();
  /** "Hello, Talk and News". */
  return (names: readonly string[], or = false): string => new Intl.ListFormat(locale.startsWith("en") ? "en-GB" : locale, { type: or ? "disjunction" : "conjunction" }).format([...new Set(names)]);
};

/** "1 person", "33 people". */
export const usePeople = () => {
  const { t } = useI18n();
  return (n: number): string => t(n === 1 ? "rn.onePerson" : "rn.people", { n });
};

/** Words that say how many people: each has a second form, with "1" at the end of its key, for one person alone. */
type Counted = { [K in MessageKey]: `${K}1` extends MessageKey ? K : never }[MessageKey];
export const useCounted = () => {
  const { t } = useI18n();
  const people = usePeople();
  return (n: number, key: Counted, more: Record<string, string | number> = {}): string => t(n === 1 ? `${key}1` : key, { people: people(n), ...more });
};

/** A step that wants a second look: what it does, the button that does it, and the way back. */
export function Ask({ title, children, label, danger = false, busy, failed, onDo, onClose, stay }: { title: ReactNode; children: ReactNode; label: ReactNode; danger?: boolean; busy: boolean; failed: ReactNode; onDo: () => void; onClose: () => void; stay?: ReactNode }) {
  const { t } = useI18n();
  return (
    <Sheet title={title} onClose={onClose} foot={<><Btn kind={danger ? "danger" : "primary"} large busy={busy} onClick={onDo}>{label}</Btn><Btn large onClick={onClose}>{stay ?? t("rn.leaveIt")}</Btn></>}>
      <div className="col" style={{ fontSize: 18 }}>{children}</div>
      {failed}
    </Sheet>
  );
}
