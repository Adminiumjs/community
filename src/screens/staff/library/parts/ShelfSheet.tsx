/** A collection: its name, where it stands, and whether members see it. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, SelectField, Switch, TextBox, TextField } from "../../../../components/ui.tsx";
import { ABOUT_MOST, dropShelf, homeOf, saveShelf, SHELF_MOST, type Shelf, type ShelfDraft } from "../../../../data/people/library.ts";
import type { Place } from "../../../../data/people/spaces.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { useWhoSees } from "../../events/Events.tsx";
import { useSave } from "../../settings/parts/shared.tsx";

/** `onClose` gets the collection's number once it was saved, an empty one once it is gone, null when nothing was done. */
export function ShelfSheet({ port, shelf, places, last, onClose }: { port: TeamPort; shelf: Shelf | null; places: readonly Place[]; last: number; onClose: (id: string | null) => void }) {
  const { t } = useI18n();
  const who = useWhoSees();
  const { run, busy, failed } = useSave();
  const [d, setD] = useState<ShelfDraft>(() => (shelf === null ? { title: "", about: "", spaceId: homeOf(places), active: true } : { title: shelf.title, about: shelf.about, spaceId: shelf.space?.id ?? "", active: shelf.active }));
  const fixed = shelf !== null && shelf.items.length > 0;
  const space = places.find((p) => p.id === d.spaceId) ?? null;
  return (
    <Sheet
      title={t(shelf === null ? "pe.newShelf" : "pe.editShelf")} onClose={() => onClose(null)}
      foot={<><Btn kind="primary" large busy={busy} disabled={d.title.trim() === "" || d.spaceId === ""} onClick={() => void run(() => saveShelf(port, shelf, d, last + 1), (id) => { tell(t("pe.saved")); onClose(id); })}>{t("pe.save")}</Btn><Btn large onClick={() => onClose(null)}>{t("pe.leaveIt")}</Btn>
        {shelf !== null && !fixed && port.me().can("collections", "delete") ? <Btn kind="quiet" large busy={busy} onClick={() => void run(() => dropShelf(port, shelf.id), () => { tell(t("pe.dropped")); onClose(""); })}><span className="danger">{t("pe.delete")}</span></Btn> : null}</>}
    >
      <TextField label={t("pe.shelfName")} value={d.title} maxLength={SHELF_MOST} dir="auto" placeholder={t("pe.shelfNameLike")} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <TextBox label={t("pe.about")} aside={t("pe.ifYouLike")} value={d.about} maxLength={ABOUT_MOST} rows={2} onChange={(e) => setD({ ...d, about: e.target.value })} />
      <SelectField label={t("pe.space")} value={d.spaceId} disabled={fixed} onPick={(spaceId) => setD({ ...d, spaceId })} options={places.filter((p) => p.open || p.id === d.spaceId).map((p) => ({ value: p.id, label: p.name }))} hint={<>{space === null ? null : space.access === "all" ? t("pe.seesAll") : t("pe.seesSome", { who: who(space) })}{fixed ? ` ${t("pe.shelfFixed")}` : null}</>} />
      {shelf === null ? null : <Switch checked={d.active} onChange={(active) => setD({ ...d, active })} label={t("pe.shelfShown")} sub={t("pe.shelfShownSub")} />}
      {failed}
    </Sheet>
  );
}
