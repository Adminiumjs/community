/** The team as members see it: a name card for everybody who writes here. Who may do what is Adminium's to say. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Note } from "../../../../components/States.tsx";
import { Avatar, Btn, SelectField, Tag, TextField } from "../../../../components/ui.tsx";
import { readCards, showCard } from "../../../../data/run/settings.ts";
import { saveCard, type Card } from "../../../../data/run/start.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { Colleague, TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { CardSheet } from "./CardSheet.tsx";
import { Ask, Read, TeamPicture, useSave } from "./shared.tsx";

export const TeamPart = ({ port }: { port: TeamPort }) => <Read read={() => Promise.all([readCards(port), port.staff().catch(() => [])])}>{([cards, accounts]) => <Cards port={port} cards={cards} accounts={accounts} />}</Read>;
function Cards({ port, cards, accounts }: { port: TeamPort; cards: readonly Card[]; accounts: readonly Colleague[] }) {
  const { t } = useI18n();
  const save = useSave();
  const [open, setOpen] = useState<Card | "mine" | "other" | null>(null);
  const [hide, setHide] = useState<Card | null>(null);
  const me = port.me().id;
  const mine = cards.some((c) => c.userId === me);
  const free = accounts.filter((a) => a.id !== me && !cards.some((c) => c.userId === a.id));
  return (
    <div className="rn-two">
      <section className="col">
        <h2 className="h2">{t("rn.cards")}</h2>
        <p className="mu">{t("rn.cardsSub")}</p>
        <ul>
          {cards.map((c) => (
            <li key={c.id} className="rn-line row wrap">
              {c.picture === null ? <Avatar name={c.name} /> : <span className="rn-pic square" style={{ width: 44 }}><TeamPicture port={port} id={c.picture} /></span>}
              <div className="grow" style={{ minWidth: 160 }}><p className="b">{c.name} {c.active ? null : <Tag>{t("rn.hidden")}</Tag>}{c.userId === null ? <Tag>{t("rn.noAccount")}</Tag> : null}</p>{c.about === null || c.about === "" ? null : <p className="s mu" dir="auto">{c.about}</p>}</div>
              <Btn aria-label={t("rn.changeNamed", { name: c.name })} onClick={() => setOpen(c)}>{t("rn.change")}</Btn>
              {c.active ? <Btn kind="quiet" aria-label={t("rn.hideNamed", { name: c.name })} onClick={() => setHide(c)}>{t("rn.hide")}</Btn> : <Btn kind="quiet" busy={save.busy} aria-label={t("rn.showNamed", { name: c.name })} onClick={() => void save.run(() => showCard(port, c.id, true))}>{t("rn.show")}</Btn>}
            </li>
          ))}
        </ul>
        <div className="row wrap">
          {mine ? null : <Btn kind="primary" onClick={() => setOpen("mine")}>{t("rn.makeMine")}</Btn>}
          {free.length > 0 ? <Btn icon="plus" onClick={() => setOpen("other")}>{t("rn.makeOther")}</Btn> : null}
        </div>
        {hide === null ? save.failed : null}
      </section>
      <div className="rn-stack">
        <Note icon="users" title={t("rn.whoMayWhat")} action={<a className="btn" href="/settings/team" target="_top">{t("rn.toUsers")}</a>}>{t("rn.whoMayWhatSub")}</Note>
      </div>
      {open === "other" ? <OtherCard port={port} free={free} onClose={() => setOpen(null)} /> : open !== null ? <CardSheet port={port} card={open === "mine" ? null : open} accounts={open === "mine" ? [] : accounts.filter((a) => a.id === open.userId || !cards.some((c) => c.userId === a.id))} title={t(open === "mine" ? "rn.makeMine" : "rn.changeCard")} onClose={() => setOpen(null)} /> : null}
      {hide === null ? null : <Ask title={t("rn.hideTitle", { name: hide.name })} label={t("rn.hide")} busy={save.busy} failed={save.failed} onClose={() => setHide(null)} onDo={() => void save.run(() => showCard(port, hide.id, false), () => setHide(null))}><p>{t("rn.hideSays")}</p></Ask>}
    </div>
  );
}
function OtherCard({ port, free, onClose }: { port: TeamPort; free: readonly Colleague[]; onClose: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [who, setWho] = useState(free[0]!.id);
  const [name, setName] = useState(free[0]!.name);
  const pick = (id: string) => {
    setWho(id);
    setName(free.find((a) => a.id === id)?.name ?? "");
  };
  return (
    <Sheet title={t("rn.makeOther")} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} disabled={name.trim() === ""} onClick={() => void save.run(() => saveCard(port, null, { name, about: "", picture: undefined }, who), () => { onClose(); tell(t("rn.saved")); })}>{t("rn.save")}</Btn>}>
      <SelectField label={t("rn.whoIs")} value={who} onPick={pick} options={free.map((a) => ({ value: a.id, label: a.name === "" ? a.email : `${a.name} (${a.email})` }))} />
      <TextField label={t("rn.name")} maxLength={80} value={name} hint={t("rn.yourNameHint")} onChange={(e) => setName(e.target.value)} />
      <p className="mu">{t("rn.theyFill")}</p>
      {save.failed}
    </Sheet>
  );
}
