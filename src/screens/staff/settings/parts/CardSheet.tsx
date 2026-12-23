/** A name card of the team: what stands beside everything the team writes. Everybody has their own; the owner writes any. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, SelectField, TextField } from "../../../../components/ui.tsx";
import { saveCard, type Card } from "../../../../data/run/start.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { Colleague, TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { PictureField, useSave } from "./shared.tsx";

export function CardSheet({ port, card, title, accounts = [], onClose }: { port: TeamPort; card: Card | null; title: string; /** Who may have this card: it is changed only where somebody can be chosen. */ accounts?: readonly Colleague[]; onClose: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [name, setName] = useState(card?.name ?? port.me().name);
  const [about, setAbout] = useState(card?.about ?? "");
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [who, setWho] = useState(card?.userId ?? "");
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (name.trim() !== "") void save.run(() => saveCard(port, card, { name, about, picture }, who === (card?.userId ?? "") ? undefined : who === "" ? null : who), () => { onClose(); tell(t("rn.saved")); });
  };
  return (
    <Sheet title={title} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} onClick={press}>{t("rn.save")}</Btn>}>
      <TextField label={t("rn.name")} maxLength={80} value={name} hint={t("rn.yourNameHint")} error={tried && name.trim() === "" ? t("rn.errYourName") : null} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("rn.cardLine")} aside={t("rn.optional")} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} />
      <PictureField square port={port} table="team" column="picture" label={t("rn.picture")} hint={t("rn.optional")} value={picture === undefined ? (card?.picture ?? null) : picture} onPick={setPicture} />
      {accounts.length === 0 ? null : <SelectField label={t("rn.belongs")} hint={t("rn.belongsHint")} value={who} onPick={setWho} options={[{ value: "", label: t("rn.nobody") }, ...accounts.map((a) => ({ value: a.id, label: a.name === "" ? a.email : `${a.name} (${a.email})` }))]} />}
      {save.failed}
    </Sheet>
  );
}
