/** The library: the collections at the side, what stands in the open one, and what can be added. */
import { useState, type ReactNode } from "react";

import { teamHref } from "../../../app/address.ts";
import { OWN_FILMS } from "../../../app/features.ts";
import type { TeamScreenProps } from "../../../app/screens.ts";
import type { IconName } from "../../../components/icons.ts";
import { Nothing, Note } from "../../../components/States.tsx";
import { Back, Btn, Check, Go, Icon, IconBtn, Tag, YellowPanel } from "../../../components/ui.tsx";
import { dropItem, moveTo, publishItems, readLibrary, type Item, type ItemKind, type LibraryNow, type Shelf } from "../../../data/people/library.ts";
import { filmOf } from "../../../data/talk/film.ts";
import { safeLink } from "../../../data/talk/text.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Page } from "../../../staff/Frame.tsx";
import type { TeamPort } from "../../../staff/port.ts";
import { goTeam, tell } from "../../../staff/state.ts";
import { useWhoSees } from "../events/Events.tsx";
import "../member/people.css";
import { Ask, Read, TeamPicture, useSave } from "../settings/parts/shared.tsx";
import { ItemSheet } from "./parts/ItemSheet.tsx";
import { ShelfSheet } from "./parts/ShelfSheet.tsx";

export const KINDS: { kind: ItemKind; icon: IconName; label: MessageKey; sub?: MessageKey }[] = [
  ...(OWN_FILMS ? [{ kind: "film" as const, icon: "file-video" as const, label: "pe.k.film" as const, sub: "pe.k.filmSub" as const }] : []),
  { kind: "film_link", icon: "play", label: "pe.k.film_link" },
  ...(OWN_FILMS ? [{ kind: "sound" as const, icon: "mic" as const, label: "pe.k.sound" as const }] : []),
  { kind: "file", icon: "file-text", label: "pe.k.file", sub: "pe.k.fileSub" },
  { kind: "link", icon: "link", label: "pe.k.link" },
  { kind: "post", icon: "message-square", label: "pe.k.post" },
];

export default function Library({ port, rest }: TeamScreenProps) {
  const { t } = useI18n();
  return <Page title={t("team.library")}><Read read={() => readLibrary(port)}>{(now) => <Shelves port={port} now={now} rest={rest} />}</Read></Page>;
}
type Open = { is: "shelf"; shelf: Shelf | null } | { is: "item"; item: Item | null; kind: ItemKind } | { is: "drop"; item: Item } | null;
function Shelves({ port, now, rest }: { port: TeamPort; now: LibraryNow; rest: string | null }) {
  const { t } = useI18n();
  const who = useWhoSees();
  const { run, busy, failed } = useSave();
  const [open, setOpen] = useState<Open>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const me = port.me();
  const [adds, changes, drops] = [me.can("library_items", "create"), me.can("library_items", "update"), me.can("library_items", "delete")];
  const shelf = rest === null ? (now.shelves[0] ?? null) : (now.shelves.find((s) => s.id === rest) ?? null);
  const close = () => setOpen(null);
  const sheets = (
    <>
      {open?.is === "shelf" ? <ShelfSheet port={port} shelf={open.shelf} places={now.places} last={now.shelves.at(-1)?.position ?? 0} onClose={(id) => { close(); if (id !== null) goTeam("library", id === "" ? null : id); }} /> : null}
      {open?.is === "item" ? <ItemSheet port={port} kind={open.kind} item={open.item?.row ?? null} now={now} shelfId={shelf?.id ?? null} event={null} onClose={(id) => { close(); if (id !== null && id !== shelf?.id) goTeam("library", id); }} /> : null}
      {open?.is === "drop" ? <Ask title={t("pe.dropTitle", { title: open.item.title })} label={t("pe.delete")} danger busy={busy} failed={failed} onClose={close} onDo={() => void run(() => dropItem(port, open.item.id), () => { tell(t("pe.dropped")); close(); })}><p>{t(open.item.published ? "pe.itemDropSub" : "pe.itemDropDraft")}</p></Ask> : null}
    </>
  );
  if (now.places.length === 0) return <Nothing title={t("pe.libNoSpace")} action={<Go className="btn btn-p" href={teamHref("spaces")} onGo={() => goTeam("spaces")}>{t("team.spaces")}</Go>}>{t("pe.libNoSpaceSub")}</Nothing>;
  if (now.shelves.length === 0)
    return (
      <>
        <YellowPanel title={t("pe.libEmpty")} {...(adds ? { action: <div className="row wrap"><Btn kind="ink" large icon="plus" onClick={() => setOpen({ is: "item", item: null, kind: "file" })}>{t("pe.addFile")}</Btn><Btn kind="line" large onClick={() => setOpen({ is: "shelf", shelf: null })}>{t("pe.newShelf")}</Btn></div> } : {})}>{t("pe.libEmptySub")}</YellowPanel>
        {sheets}
      </>
    );
  const drafts = shelf?.items.filter((i) => !i.published) ?? [];
  const picked = chosen.filter((id) => drafts.some((d) => d.id === id));
  return (
    <div className={rest === null ? "pe-library" : "pe-library one"}>
      <nav className="pe-inbox" aria-label={t("pe.shelves")}>
        <ul className="pe-list">
          {now.shelves.map((s) => (
            <li key={s.id}><Go className="pe-pick" href={teamHref("library", s.id)} onGo={() => { setChosen([]); goTeam("library", s.id); }} {...(s.id === shelf?.id ? { "aria-current": "true" as const } : {})}><span className="rn-name grow pe-who"><bdi>{s.title}</bdi>{s.active ? null : <> <Tag>{t("pe.hidden")}</Tag></>}</span><span className="num mu" aria-label={t("pe.things", { n: s.items.length })}>{s.items.length}</span></Go></li>
          ))}
        </ul>
        {me.can("collections", "create") ? <Btn icon="plus" className="start" onClick={() => setOpen({ is: "shelf", shelf: null })}>{t("pe.newShelf")}</Btn> : null}
      </nav>
      <div className="col pe-shelf" style={{ gap: 20, minWidth: 0 }}>
        <span className="pe-only-small"><Back href={teamHref("library")} onGo={() => goTeam("library")}>{t("pe.shelves")}</Back></span>
        {shelf === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : (
          <>
            <header className="row wrap between" style={{ alignItems: "flex-end", gap: 8 }}>
              <div style={{ minWidth: 0 }}><h2 style={{ fontSize: 32 }}><bdi>{shelf.title}</bdi></h2><p className="mu">{t("pe.shelfIn", { space: shelf.space?.name ?? "", who: who(shelf.space) })}</p>{shelf.about === "" ? null : <p dir="auto" style={{ marginTop: 6 }}>{shelf.about}</p>}</div>
              {me.can("collections", "update") ? (
                <span className="row" style={{ gap: 4 }}>
                  <IconBtn icon="arrow-up" label={t("pe.moveUp", { title: shelf.title })} disabled={busy || now.shelves[0]?.id === shelf.id} onClick={() => void run(() => moveTo(port, "collections", now.shelves, shelf.id, -1))} />
                  <IconBtn icon="arrow-down" label={t("pe.moveDown", { title: shelf.title })} disabled={busy || now.shelves.at(-1)?.id === shelf.id} onClick={() => void run(() => moveTo(port, "collections", now.shelves, shelf.id, 1))} />
                  <Btn onClick={() => setOpen({ is: "shelf", shelf })}>{t("pe.edit")}</Btn>
                </span>
              ) : null}
            </header>
            {shelf.active ? null : <Note icon="eye-off">{t("pe.shelfHidden")}</Note>}
            {shelf.active && shelf.space !== null && !shelf.space.open ? <Note tone="warn" icon="lock">{t("pe.shelfShut", { space: shelf.space.name })}</Note> : null}
            {picked.length > 0 ? <div className="pe-bar sticks"><p className="b grow" role="status">{t("pe.nChosen", { n: picked.length })}</p><Btn kind="primary" busy={busy} onClick={() => void run(() => publishItems(port, picked), () => { setChosen([]); tell(t("pe.published")); })}>{t("pe.publishN", { n: picked.length })}</Btn><Btn kind="quiet" onClick={() => setChosen([])}>{t("pe.clear")}</Btn></div> : null}
            {failed}
            {shelf.items.length === 0 ? <p className="mu">{t("pe.shelfEmpty")}</p> : (
              <ul className="pe-items">
                {shelf.items.map((item, i) => (
                  <Line key={item.id} port={port} item={item}
                    pick={drafts.length > 1 && changes && !item.published ? <Check checked={chosen.includes(item.id)} onChange={(on) => setChosen((all) => (on ? [...all, item.id] : all.filter((x) => x !== item.id)))} label={<span className="vh">{t("pe.choose", { name: item.title })}</span>} /> : null}
                    tools={changes ? (
                      <>
                        <IconBtn icon="arrow-up" label={t("pe.moveUp", { title: item.title })} disabled={busy || i === 0} onClick={() => void run(() => moveTo(port, "library_items", shelf.items, item.id, -1))} />
                        <IconBtn icon="arrow-down" label={t("pe.moveDown", { title: item.title })} disabled={busy || i === shelf.items.length - 1} onClick={() => void run(() => moveTo(port, "library_items", shelf.items, item.id, 1))} />
                        <Btn aria-label={t("pe.editNamed", { title: item.title })} onClick={() => setOpen({ is: "item", item, kind: item.kind })}>{t("pe.edit")}</Btn>
                        {drops ? <Btn kind="quiet" aria-label={t("pe.deleteNamed", { title: item.title })} onClick={() => setOpen({ is: "drop", item })}>{t("pe.delete")}</Btn> : null}
                      </>
                    ) : null} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {adds && shelf !== null ? (
        <section className="col pe-add" style={{ gap: 12 }}>
          <h2 style={{ fontSize: 24 }}>{t("pe.add")}</h2>
          <div className="pe-acts">{KINDS.map((k) => <Btn key={k.kind} icon={k.icon} onClick={() => setOpen({ is: "item", item: null, kind: k.kind })}>{t(k.label)}{k.sub === undefined ? null : <span className="mu" style={{ fontWeight: 400 }}> {t(k.sub)}</span>}</Btn>)}</div>
          <p className="s mu">{t(OWN_FILMS ? "pe.fastLine" : "pe.filmsLater")}</p>
        </section>
      ) : null}
      {sheets}
    </div>
  );
}
function Line({ port, item, pick, tools }: { port: TeamPort; item: Item; pick: ReactNode; tools: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  const kind = KINDS.find((k) => k.kind === item.kind);
  const film = item.kind === "film_link" ? filmOf(String(item.row["film_link"] ?? "")) : null;
  const words = item.kind === "film_link" ? (film === null ? t("li.film") : t("li.filmOn", { service: film.service })) : item.kind === "link" ? t("li.linkTo", { host: safeLink(String(item.row["link"] ?? ""))?.host ?? "" }) : t(`li.${item.kind}`);
  return (
    <li>
      {pick}
      <span className="rn-pic pe-item-pic">{item.picture === null ? <Icon name={kind?.icon ?? "film"} size={22} /> : <TeamPicture port={port} id={item.picture} />}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <b className="b" style={{ fontSize: 18 }}><bdi>{item.title}</bdi></b> {item.published ? null : <Tag draft>{t("pe.draft")}</Tag>}
        <br /><span className="s mu">{words}{item.until === null ? "" : ` · ${t(item.past ? "pe.wasUntil" : "li.until", { day: f.day(item.until) })}`}</span>
        {item.noCaptions ? <><br /><span className="s b" style={{ color: "var(--warn)" }}>{t("pe.noCaptions")}</span></> : null}
      </span>
      {tools === null ? null : <span className="row pe-tools" style={{ gap: 4 }}>{tools}</span>}
    </li>
  );
}
