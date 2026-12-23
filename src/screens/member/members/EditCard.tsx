/** One's own name card: what others see, and nothing of the account. */
import { useState } from "react";

import { useFile } from "../../../components/Pictures.tsx";
import { Sheet } from "../../../components/Sheet.tsx";
import { Avatar, Btn, Check, TextBox, TextField } from "../../../components/ui.tsx";
import { CardBook } from "../../../data/core/cards.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { nameProblem, type MyCard } from "../../../data/talk/members.ts";
import { safeLink } from "../../../data/talk/text.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { PICTURE_TYPES, PICTURES } from "../../../data/talk/upload.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { refreshMe, say } from "../../../state/app.ts";
import { Chooser, ShotList } from "../post/parts/ShotList.tsx";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { useShots } from "../post/parts/useShots.ts";

export function EditCard({ port, card, onClose }: { port: MemberPort; card: MyCard; onClose: (changed: boolean) => void }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [v, setV] = useState(card);
  const [noPicture, setNoPicture] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shots = useShots(port, "change_card", "picture", 1, PICTURES);
  const held = useFile(port, card.picture === null || noPicture ? null : { door: "my_card", rowId: card.id, column: "picture" });
  const name = nameProblem(v.name);
  const link = v.link.trim() !== "" && !(safeLink(v.link)?.href.startsWith("https:") ?? false);
  const save = async () => {
    setTried(true);
    if (name !== null || link || !shots.ready || busy) return;
    setBusy(true);
    setError(null);
    const text = (s: string) => (s.trim() === "" ? null : s.trim());
    try {
      await port.change("change_card", card.id, { name: v.name.trim(), place: text(v.place), about: text(v.about), ask_me: text(v.askMe), link: text(v.link), listed: v.listed, ...(shots.values[0] !== undefined ? { picture: shots.values[0] } : noPicture ? { picture: null } : {}), ...(card.state === "shown" ? {} : { state: "shown" }) });
      CardBook.anew(port);
      await refreshMe();
      say(t("mb.saved"));
      onClose(true);
    } catch (e) {
      const trouble = troubleOf(e, port.now());
      setError(trouble.kind === "other" ? t("mb.notTaken") : words(trouble));
      setBusy(false);
    }
  };
  return (
    <Sheet title={t("mb.edit")} onClose={() => onClose(false)}>
      <form className="col" style={{ gap: 16 }} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="row wrap">
          {shots.shots.length === 0 ? <Avatar name={v.name === "" ? null : v.name} picture={held} size={72} /> : null}
          <Chooser label={t("mb.picture")} icon="image" accept={PICTURE_TYPES} multiple={false} disabled={shots.shots.length > 0} onFiles={shots.add} />
          {card.picture !== null && !noPicture && shots.shots.length === 0 ? <Btn kind="quiet" onClick={() => setNoPicture(true)}>{t("wr.remove")}</Btn> : null}
        </div>
        <ShotList port={port} shots={shots} pictures />
        <TextField label={t("mb.name")} maxLength={60} autoComplete="off" value={v.name} error={tried && name !== null ? t(name === "digits" ? "mb.nameDigits" : "mb.nameEmpty") : undefined} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <TextField label={t("mb.place")} maxLength={80} value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} />
        <TextBox label={t("mb.about")} maxLength={500} value={v.about} onChange={(e) => setV({ ...v, about: e.target.value })} />
        <TextField label={t("mb.askLabel")} maxLength={160} value={v.askMe} onChange={(e) => setV({ ...v, askMe: e.target.value })} />
        <TextField label={t("mb.link")} type="url" inputMode="url" dir="ltr" maxLength={300} placeholder="https://" value={v.link} error={tried && link ? t("mb.linkWrong") : undefined} onChange={(e) => setV({ ...v, link: e.target.value })} />
        <Check checked={v.listed} onChange={(listed) => setV({ ...v, listed })} label={t("mb.listed")} sub={t("mb.listedSub")} />
        {error !== null ? <p className="b danger" role="alert">{error}</p> : null}
        <Btn type="submit" kind="primary" className="start" busy={busy} disabled={!shots.ready}>{t("wr.save")}</Btn>
      </form>
    </Sheet>
  );
}
