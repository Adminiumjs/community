/** A name card of the team: what stands beside everything the team writes. Everybody has their own; the owner writes any. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Offline } from "../../../../components/States.tsx";
import { Btn, SelectField, TextField } from "../../../../components/ui.tsx";
import { addressOf, memberAt } from "../../../../data/run/settings.ts";
import { saveCard, type Card } from "../../../../data/run/start.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { Colleague, TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { useAsync } from "../../../../state/useAsync.ts";
import { PictureField, useSave } from "./shared.tsx";

export function CardSheet({ port, card, title, accounts = [], onClose }: { port: TeamPort; card: Card | null; title: string; /** Who may have this card: it is changed only where somebody can be chosen. */ accounts?: readonly Colleague[]; onClose: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [name, setName] = useState(card?.name ?? port.me().name);
  const [about, setAbout] = useState(card?.about ?? "");
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [who, setWho] = useState(card?.userId ?? "");
  const [tried, setTried] = useState(false);
  // Which member they are is the owner's to say: nobody pauses or bans somebody of the team.
  const owner = port.me().can("team", "create");
  const linked = useAsync(async () => (!owner || card === null || card.personId === null ? "" : addressOf(port, card.personId)), [port, owner, card?.personId]);
  const before = linked.status === "ready" ? linked.value : "";
  const [typed, setTyped] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const member = typed ?? before;
  const press = async () => {
    setTried(true);
    if (name.trim() === "") return;
    let found = false;
    await save.run(async () => {
      const changed = member.trim() !== before;
      const person = !changed ? undefined : member.trim() === "" ? null : await memberAt(port, member);
      found = !changed || member.trim() === "" || person !== null;
      if (found) await saveCard(port, card, { name, about, picture }, who === (card?.userId ?? "") ? undefined : who === "" ? null : who, person);
    }, () => {
      setUnknown(!found);
      if (!found) return;
      onClose();
      tell(t("rn.saved"));
    });
  };
  return (
    <Sheet title={title} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} disabled={linked.status === "loading"} onClick={() => void press()}>{t("rn.save")}</Btn>}>
      <TextField label={t("rn.name")} maxLength={80} value={name} hint={t("rn.yourNameHint")} error={tried && name.trim() === "" ? t("rn.errYourName") : null} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("rn.cardLine")} aside={t("rn.optional")} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} />
      <PictureField square port={port} table="team" column="picture" label={t("rn.picture")} hint={t("rn.optional")} value={picture === undefined ? (card?.picture ?? null) : picture} onPick={setPicture} />
      {accounts.length === 0 ? null : <SelectField label={t("rn.belongs")} hint={t("rn.belongsHint")} value={who} onPick={setWho} options={[{ value: "", label: t("rn.nobody") }, ...accounts.map((a) => ({ value: a.id, label: a.name === "" ? a.email : `${a.name} (${a.email})` }))]} />}
      {owner ? <TextField label={t("rn.asMember")} type="email" value={member} hint={t("rn.asMemberHint")} error={unknown ? t("rn.errNoMember") : null} onChange={(e) => { setTyped(e.target.value); setUnknown(false); }} /> : null}
      {linked.status === "error" ? <Offline onRetry={linked.reload} /> : null}
      {save.failed}
    </Sheet>
  );
}
