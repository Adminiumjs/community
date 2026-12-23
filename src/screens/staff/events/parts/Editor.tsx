/**
 * An event being written, and one people already said yes to. Before it is on, everything may change; after that its time and
 * place change only by moving it, so that whoever comes hears of it.
 */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../../app/address.ts";
import { EventView } from "../../../../app/pieces.tsx";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Note } from "../../../../components/States.tsx";
import { Btn, Go, Radio, SelectField, Switch, TextBox, TextField } from "../../../../components/ui.tsx";
import { num, str, type Row } from "../../../../data/core/rows.ts";
import { ABOUT_MOST, cancelEvent, cityOf, draftOf, dropDraft, givePlace, lacksLink, momentsOf, moveEvent, newEvent, PLACE_MOST, problemsOf, publish, saveDraft, saveWords, tellsPeople, TITLE_MOST, WHY_MOST, type Comer, type EventDraft, type EventWhole, type Wrong } from "../../../../data/people/events.ts";
import type { Place } from "../../../../data/people/spaces.ts";
import type { Card } from "../../../../data/run/start.ts";
import { formatFor } from "../../../../i18n/format.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { goTeam, tell } from "../../../../staff/state.ts";
import { Day } from "../../../member/events/pieces.tsx";
import { FacePic, useNamed } from "../../member/shared.tsx";
import { Ask, useSave } from "../../settings/parts/shared.tsx";
import { useWhoSees } from "../Events.tsx";
import { TellSheet } from "./TellSheet.tsx";

/** "New York 12:00 · Osaka 02:00, the next day": where its people are, by their clocks. */
export function Zones({ draft, zones }: { draft: EventDraft; zones: readonly string[] }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const at = momentsOf(draft, f.zone);
  const others = at === null ? [] : zones.flatMap((zone) => {
    try {
      const own = formatFor(locale, zone, "EUR");
      const day = own.dayOf(at.start);
      const time = `${cityOf(zone)} ${own.time(at.start)}`;
      return [day === draft.day ? time : `${time}, ${t(day > draft.day ? "pe.nextDay" : "pe.dayBefore")}`];
    } catch {
      return [];
    }
  });
  return <p className="s mu">{t("pe.zone", { city: cityOf(f.zone) })}{others.length === 0 ? null : <> <span className="num">{others.join(" · ")}.</span></>}</p>;
}
function Times({ draft, change, wrong }: { draft: EventDraft; change: (more: Partial<EventDraft>) => void; wrong: Set<Wrong> }) {
  const { t } = useI18n();
  return (
    <div className="pe-times">
      <TextField label={t("pe.day")} type="date" value={draft.day} onChange={(e) => change({ day: e.target.value })} {...(wrong.has("past") ? { error: t("pe.evPastDay") } : {})} />
      <TextField label={t("pe.from")} type="time" value={draft.from} onChange={(e) => change({ from: e.target.value })} />
      <TextField label={t("pe.until")} type="time" value={draft.until} onChange={(e) => change({ until: e.target.value })} />
    </div>
  );
}
function Where({ draft, change, wrong }: { draft: EventDraft; change: (more: Partial<EventDraft>) => void; wrong: Set<Wrong> }) {
  const { t } = useI18n();
  return (
    <>
      <fieldset className="rn-set">
        <legend>{t("pe.where")}</legend>
        <div className="row wrap" style={{ gap: 28 }}>
          <Radio name="where" checked={draft.kind === "call"} onChange={() => change({ kind: "call" })} label={t("pe.inCall")} />
          <Radio name="where" checked={draft.kind === "place"} onChange={() => change({ kind: "place" })} label={t("pe.atPlace")} />
        </div>
      </fieldset>
      {draft.kind === "place" ? <TextField label={t("pe.place")} value={draft.place} maxLength={PLACE_MOST} dir="auto" onChange={(e) => change({ place: e.target.value })} hint={t("pe.placeHint")} {...(wrong.has("place") ? { error: t("pe.placeMissing") } : {})} /> : null}
    </>
  );
}

type Open = null | "preview" | "move" | "cancel" | "drop" | "tell";
export function Editor({ port, event, places, hosts, zones, mine }: { port: TeamPort; event: EventWhole | null; places: Place[]; hosts: Card[]; zones: string[]; mine: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const who = useWhoSees();
  const { run, busy, failed } = useSave();
  const [draft, setDraft] = useState<EventDraft>(() => (event === null ? newEvent(port, places, mine) : draftOf(event.row, port.zone())));
  const [open, setOpen] = useState<Open>(null);
  const [asked, setAsked] = useState(false);
  const change = (more: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...more }));
  const on = event !== null && event.standing !== "draft";
  const coming = num(event?.row["coming"]) ?? 0;
  const space = places.find((s) => s.id === draft.spaceId) ?? null;
  const wrong = problemsOf(draft, port, !on, coming);
  // A draft may be put away half done; only what cannot be kept at all stops it.
  const stops = [...wrong].some((w) => ["title", "time", "space", "link", "places"].includes(w));
  const show = asked || on ? wrong : new Set([...wrong].filter((w) => w === "link" || w === "places"));
  const onShop = draft.onShop && space?.access === "all";
  const may = port.me().can("events", event === null ? "create" : "update");
  const late = event !== null && lacksLink(event.row, port.now()) && draft.link.trim() === "";
  const from = event === null ? null : str(event.row["link_from"]);
  const go = (publishIt: boolean) => {
    setAsked(true);
    if (publishIt ? wrong.size > 0 : stops) return;
    void run(async () => {
      const id = await saveDraft(port, event?.id ?? null, draft, onShop);
      if (publishIt) await publish(port, id);
      return id;
    }, (id) => {
      tell(t(publishIt ? "pe.evIsOn" : "pe.saved"));
      if (event === null || publishIt) goTeam("event", id);
      if (publishIt) announce.add(id);
    });
  };
  const words = () => {
    if (wrong.has("title") || wrong.has("link") || wrong.has("places")) return;
    void run(() => saveWords(port, event!.id, draft, onShop), () => tell(t("pe.saved")));
  };
  const shown = open ?? (event !== null && on && announce.has(event.id) ? "tell" : null);
  const close = () => { if (event !== null) announce.delete(event.id); setOpen(null); };
  const at = momentsOf(draft, port.zone());
  const row: Row = { ...(event?.row ?? {}), title: draft.title, body: draft.body, starts_at: at?.start, ends_at: at?.end, where_kind: draft.kind, place: draft.kind === "place" ? draft.place : null, places: draft.places === "" ? null : Number(draft.places), coming, state: "published", link_from: at === null ? null : new Date(Date.parse(at.start) - 3_600_000).toISOString() };
  return (
    <div className="pe-edit">
      <form className="rn-form" onSubmit={(e) => { e.preventDefault(); if (on) words(); else go(false); }}>
        {on ? null : <Note>{t(event === null ? "pe.evNewNote" : "pe.evDraftNote")}</Note>}
        <TextField className="tk-title" label={t("pe.title")} value={draft.title} maxLength={TITLE_MOST} dir="auto" onChange={(e) => change({ title: e.target.value })} {...(show.has("title") ? { error: t("pe.titleMissing") } : {})} />
        <TextBox className="pe-tall" label={t("pe.whatHappens")} value={draft.body} maxLength={ABOUT_MOST} rows={5} onChange={(e) => change({ body: e.target.value })} />
        {on ? (
          <div className="row wrap between pe-when" style={{ gap: 12 }}>
            <p><b className="b num">{f.slot(String(event.row["starts_at"]), String(event.row["ends_at"]))}</b><br />{event.row["where_kind"] === "place" ? <bdi>{str(event.row["place"])}</bdi> : t("pe.inCall")}</p>
            {event.standing === "coming" && may ? <Btn onClick={() => setOpen("move")}>{t("pe.move")}</Btn> : null}
          </div>
        ) : <><Times draft={draft} change={change} wrong={show} />{show.has("time") ? <p className="s b danger" role="alert">{t("pe.timeMissing")}</p> : null}<Zones draft={draft} zones={zones} /><Where draft={draft} change={change} wrong={show} /></>}
        {draft.kind === "call" && (!on || event.row["where_kind"] !== "place") ? (
          <TextField label={t("pe.callLink")} type="url" inputMode="url" dir="ltr" placeholder="https://" value={draft.link} maxLength={500} onChange={(e) => change({ link: e.target.value })} hint={from !== null && on ? t("pe.linkFrom", { time: f.time(from) }) : t("pe.linkHour")}
            {...(show.has("link") ? { error: t("pe.linkWrong") } : late ? { error: t("pe.linkLate", { n: coming, time: f.time(String(event.row["starts_at"])), from: f.time(from ?? String(event.row["starts_at"])) }) } : {})} />
        ) : null}
        <TextField label={t("pe.places")} aside={t("pe.placesNone")} inputMode="numeric" value={draft.places} onChange={(e) => change({ places: e.target.value })} {...(show.has("places") ? { error: coming > 1 ? t("pe.placesFew", { n: coming }) : t("pe.placesWrong") } : {})} />
        <div className="rn-pair">
          {on ? <div><p className="b">{t("pe.space")}</p><p dir="auto">{space?.name}</p><p className="s mu">{space?.access === "all" ? t("pe.seesAll") : t("pe.seesSome", { who: who(space) })}</p></div> : <SelectField label={t("pe.space")} value={draft.spaceId} onPick={(spaceId) => change({ spaceId })} options={places.filter((s) => s.open || s.id === draft.spaceId).map((s) => ({ value: s.id, label: s.name }))} hint={space === null ? undefined : space.access === "all" ? t("pe.seesAll") : t("pe.seesSome", { who: who(space) })} {...(show.has("space") ? { error: t("pe.spaceMissing") } : {})} />}
          <SelectField label={t("pe.host")} value={draft.hostId} onPick={(hostId) => change({ hostId })} options={[{ value: "", label: t("pe.hostNone") }, ...hosts.map((h) => ({ value: h.id, label: h.name }))]} />
        </div>
        <Switch checked={onShop} disabled={space?.access !== "all"} onChange={(x) => change({ onShop: x })} label={t("pe.evOnShop")} sub={t(space?.access === "all" ? "pe.evOnShopSub" : "pe.evOnShopNo")} />
        {failed}
        {!may ? null : (
          <div className="rn-foot">
            {on ? <Btn type="submit" kind="primary" large busy={busy}>{t("pe.save")}</Btn> : <><Btn kind="primary" large busy={busy} onClick={() => go(true)}>{t("pe.publish")}</Btn><Btn type="submit" large busy={busy}>{t("pe.saveDraft")}</Btn></>}
            <Btn large icon="eye" disabled={at === null} onClick={() => setOpen("preview")}>{t("pe.preview")}</Btn>
            <span className="grow" />
            {event?.standing === "coming" ? <Btn kind="quiet" onClick={() => setOpen("cancel")}><span className="danger">{t("pe.evCancel")}</span></Btn> : null}
            {event?.standing === "draft" ? <Btn kind="quiet" onClick={() => setOpen("drop")}><span className="danger">{t("pe.draftDrop")}</span></Btn> : null}
          </div>
        )}
      </form>
      <aside className="pe-beside">
        {late ? <section className="yellow col" style={{ gap: 4 }}><p className="b">{t(event.standing === "on" ? "pe.linkNow" : "pe.linkSoon", { when: f.when(String(event.row["starts_at"])) })}</p><p className="s">{t("pe.linkToday")}</p></section> : null}
        {at === null ? null : <div className="col" style={{ gap: 8 }}><p className="lab">{t("pe.memberSees")}</p><section className="yellow col pe-mini" style={{ gap: 6 }}><Day event={row} /><b className="rn-name" dir="auto">{draft.title === "" ? t("pe.noTitle") : draft.title}</b><span className="s num">{f.when(at.start)} · {draft.kind === "place" ? <bdi>{draft.place === "" ? t("pe.atPlace") : draft.place}</bdi> : t("ev.call")}</span></section></div>}
        {event !== null && on ? <Comers port={port} event={event} /> : null}
        {event?.standing === "coming" && port.me().can("posts", "create") ? <Btn icon="mail" onClick={() => setOpen("tell")}>{t("pe.tellPeople")}</Btn> : null}
      </aside>
      {shown === "preview" ? <Sheet title={t("pe.preview")} onClose={close}><div className="pe-preview"><EventView event={row} spaceName={space?.name ?? ""} now={port.now()} coming={false} callLink={null} /></div></Sheet> : null}
      {shown === "move" && event !== null ? <Move port={port} event={event} zones={zones} onClose={close} onMoved={(d) => setDraft((now) => ({ ...now, day: d.day, from: d.from, until: d.until, kind: d.kind, place: d.place, link: d.link }))} /> : null}
      {shown === "cancel" && event !== null ? <Cancel port={port} event={event} onClose={close} /> : null}
      {shown === "drop" && event !== null ? <Ask title={t("pe.dropTitle", { title: draft.title })} label={t("pe.draftDrop")} danger busy={busy} failed={failed} onClose={close} onDo={() => void run(() => dropDraft(port, event.id), () => { tell(t("pe.dropped")); goTeam("events"); })}><p>{t("pe.dropSub")}</p></Ask> : null}
      {shown === "tell" && event !== null ? <TellSheet port={port} event={event} spaceName={space?.name ?? ""} onClose={close} /> : null}
    </div>
  );
}
/** Events published from this page a moment ago: asked about the mail once, when they open again as what they are now. */
const announce = new Set<string>();

/** Who comes, and who waits for a place in the order they asked. */
function Comers({ port, event }: { port: TeamPort; event: EventWhole }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  const named = useNamed();
  const [all, setAll] = useState(false);
  const f = useFormat();
  const name = (p: Comer) => <Go href={teamHref("member", p.id)} onGo={() => goTeam("member", p.id)} className="plain row" style={{ gap: 10, minHeight: 44 }}><FacePic port={port} name={p.name} picture={p.picture} size={28} /><span className="pe-who">{named(p.name)}</span></Go>;
  const list = all ? event.coming : event.coming.slice(0, 8);
  const gives = port.me().can("event_replies", "update") && event.standing === "coming";
  return (
    <>
      {event.waiting.length === 0 ? null : (
        <section className="col" style={{ gap: 6 }}>
          <h2 className="h3">{t("pe.waiting", { n: event.waiting.length })}</h2>
          <p className="s mu">{event.free === null ? t("pe.waitFreeAll") : event.free === 0 ? t("pe.waitFull") : t(event.free === 1 ? "pe.waitFreeOne" : "pe.waitFree", { n: event.free })}</p>
          <ol className="pe-list">
            {event.waiting.map((p) => (
              <li key={p.id} className="rn-line pe-wait">
                {name(p)}<span className="s mu num">{t("pe.waitSince", { when: f.when(p.since) })}</span>
                {!gives ? null : <span className="row wrap" style={{ gap: 4 }}><Btn busy={busy} disabled={event.free === 0} aria-label={t("pe.givePlaceTo", { name: named(p.name) })} onClick={() => void run(() => givePlace(port, p.replyId, true), () => tell(t("pe.placeGiven", { name: named(p.name) })))}>{t("pe.givePlace")}</Btn><Btn kind="quiet" busy={busy} aria-label={t("pe.offListNamed", { name: named(p.name) })} onClick={() => void run(() => givePlace(port, p.replyId, false), () => tell(t("pe.offListDone", { name: named(p.name) })))}>{t("pe.offList")}</Btn></span>}
              </li>
            ))}
          </ol>
          {failed}
        </section>
      )}
      <section className="col" style={{ gap: 6 }}>
        <h2 className="h3">{t("pe.whoComes", { n: event.coming.length })}</h2>
        {event.coming.length === 0 ? <p className="mu">{t("pe.evNobody")}</p> : <ul>{list.map((p) => <li key={p.id}>{name(p)}</li>)}</ul>}
        {event.coming.length > list.length ? <Btn kind="quiet" className="start" onClick={() => setAll(true)}>{t("pe.showAll", { n: event.coming.length })}</Btn> : null}
      </section>
    </>
  );
}

const people = (t: ReturnType<typeof useI18n>["t"], one: "pe.moveOne" | "pe.cancelOne", many: "pe.moveMany" | "pe.cancelMany", none: "pe.moveNone" | "pe.cancelNone", n: number): ReactNode => (n === 0 ? t(none) : t(n === 1 ? one : many, { n }));
function Move({ port, event, zones, onClose, onMoved }: { port: TeamPort; event: EventWhole; zones: string[]; onClose: () => void; onMoved: (d: EventDraft) => void }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  const [draft, setDraft] = useState(() => draftOf(event.row, port.zone()));
  const [why, setWhy] = useState("");
  const wrong = problemsOf(draft, port, true, event.coming.length);
  const change = (more: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...more }));
  const n = event.coming.length;
  const tells = n > 0 && tellsPeople(event.row, draft, port.zone());
  const was = draftOf(event.row, port.zone());
  const same = (["day", "from", "until", "kind", "place", "link"] as const).every((k) => was[k] === draft[k]);
  const bad = wrong.has("time") || wrong.has("past") || wrong.has("place") || wrong.has("link");
  return (
    <Sheet title={t("pe.moveTitle", { title: str(event.row["title"]) ?? "" })} onClose={onClose} foot={<><Btn kind="primary" large busy={busy} disabled={bad || same || (tells && why.trim() === "")} onClick={() => void run(() => moveEvent(port, event.id, draft, why), () => { onMoved(draft); tell(t(tells ? "pe.movedTold" : "pe.saved")); onClose(); })}>{people(t, "pe.moveOne", "pe.moveMany", "pe.moveNone", tells ? n : 0)}</Btn><Btn large onClick={onClose}>{t("pe.leaveIt")}</Btn></>}>
      <Times draft={draft} change={change} wrong={wrong} />
      <Zones draft={draft} zones={zones} />
      <Where draft={draft} change={change} wrong={wrong} />
      {draft.kind === "call" && was.kind === "place" ? <TextField label={t("pe.callLink")} type="url" dir="ltr" placeholder="https://" value={draft.link} maxLength={500} onChange={(e) => change({ link: e.target.value })} hint={t("pe.linkHour")} {...(wrong.has("link") ? { error: t("pe.linkWrong") } : {})} /> : null}
      <TextField label={t("pe.whyOne")} value={why} maxLength={WHY_MOST} dir="auto" onChange={(e) => setWhy(e.target.value)} hint={t(n === 0 ? "pe.whyNobody" : "pe.whyMove")} />
      {failed}
    </Sheet>
  );
}
function Cancel({ port, event, onClose }: { port: TeamPort; event: EventWhole; onClose: () => void }) {
  const { t } = useI18n();
  const { run, busy, failed } = useSave();
  const [why, setWhy] = useState("");
  const n = event.coming.length;
  return (
    <Sheet title={t("pe.cancelTitle", { title: str(event.row["title"]) ?? "" })} onClose={onClose} foot={<><Btn kind="danger" large busy={busy} disabled={n > 0 && why.trim() === ""} onClick={() => void run(() => cancelEvent(port, event.id, why), () => { tell(t("pe.cancelDone")); onClose(); })}>{people(t, "pe.cancelOne", "pe.cancelMany", "pe.cancelNone", n)}</Btn><Btn large onClick={onClose}>{t("pe.keepIt")}</Btn></>}>
      <TextField label={t("pe.whyOne")} value={why} maxLength={WHY_MOST} dir="auto" onChange={(e) => setWhy(e.target.value)} hint={t(n === 0 ? "pe.whyNobody" : "pe.whyCancel")} />
      <p className="mu">{t("pe.cancelFinal")}</p>
      {failed}
    </Sheet>
  );
}
