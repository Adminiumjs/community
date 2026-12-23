/** The three things to write on the first evening, and to change later: who you are, the welcome, the question. */
import { useState } from "react";

import { Sheet } from "../../../../components/Sheet.tsx";
import { Btn, TextBox, TextField } from "../../../../components/ui.tsx";
import { str } from "../../../../data/core/rows.ts";
import { saveQuestion, saveWelcome, saveWho, type StartNow } from "../../../../data/run/start.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { team, tell } from "../../../../staff/state.ts";
import { PictureField, useSave } from "../../settings/parts/shared.tsx";

interface Props { port: TeamPort; now: StartNow; onClose: () => void }

export function WhoSheet({ port, now, onClose }: Props) {
  const { t } = useI18n();
  const save = useSave();
  const [community, setCommunity] = useState(str(now.settings["name"]) ?? "");
  const [name, setName] = useState(now.card?.name ?? port.me().name);
  const [about, setAbout] = useState(now.card?.about ?? "");
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (community.trim() === "" || name.trim() === "") return;
    void save.run(() => saveWho(port, now, { community, name, about, picture }), () => {
      team.set((s) => ({ settings: { ...s.settings, name: community.trim() } }));
      onClose();
      tell(t("rn.saved"));
    });
  };
  return (
    <Sheet title={t("rn.showWho")} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} onClick={press}>{t("rn.save")}</Btn>}>
      <TextField label={t("rn.communityName")} maxLength={80} value={community} hint={t("rn.communityNameHint")} error={tried && community.trim() === "" ? t("rn.errName") : null} onChange={(e) => setCommunity(e.target.value)} />
      <TextField label={t("rn.yourName")} maxLength={80} value={name} hint={t("rn.yourNameHint")} error={tried && name.trim() === "" ? t("rn.errYourName") : null} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("rn.oneSentence")} aside={t("rn.optional")} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} />
      <PictureField square port={port} table="team" column="picture" label={t("rn.yourPicture")} hint={t("rn.optional")} value={picture === undefined ? (now.card?.picture ?? null) : picture} onPick={setPicture} />
      {save.failed}
    </Sheet>
  );
}
export function WelcomeSheet({ port, now, onClose }: Props) {
  const { t } = useI18n();
  const save = useSave();
  const [title, setTitle] = useState(now.welcome?.title ?? "");
  const [body, setBody] = useState(now.welcome?.body ?? "");
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (body.trim() === "") return;
    void save.run(() => saveWelcome(port, now, { title, body, ...(picture === undefined ? {} : { pictures: picture === null ? [] : [picture] }) }, { newsName: t("first.news"), talkName: t("first.talk") }), () => { onClose(); tell(t("rn.welcomeStands")); });
  };
  return (
    <Sheet title={t("rn.writeWelcome")} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} onClick={press}>{t(now.welcome === null ? "rn.putUp" : "rn.save")}</Btn>}>
      <p>{t("rn.welcomeHelp")}</p>
      <TextField label={t("rn.heading")} aside={t("rn.optional")} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextBox label={t("rn.yourWelcomeText")} rows={6} maxLength={10000} value={body} error={tried && body.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setBody(e.target.value)} />
      <PictureField port={port} table="posts" column="pictures" label={t("rn.picture")} hint={t("rn.optional")} value={picture === undefined ? (now.welcome?.picture ?? null) : picture} onPick={setPicture} />
      {save.failed}
    </Sheet>
  );
}
export function QuestionSheet({ port, now, onClose }: Props) {
  const { t } = useI18n();
  const save = useSave();
  const [title, setTitle] = useState(now.question?.title ?? "");
  const [body, setBody] = useState(now.question?.body ?? "");
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (title.trim() === "") return;
    void save.run(() => saveQuestion(port, now, { title, body }, { newsName: t("first.news"), talkName: t("first.talk") }), () => { onClose(); tell(t(now.question === null ? "rn.asked" : "rn.saved")); });
  };
  return (
    <Sheet title={t("rn.askOne")} onClose={onClose} foot={<Btn kind="primary" large busy={save.busy} onClick={press}>{t(now.question === null ? "rn.askIt" : "rn.save")}</Btn>}>
      <TextField label={t("rn.theQuestion")} maxLength={140} value={title} error={tried && title.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setTitle(e.target.value)} />
      <TextBox label={t("rn.moreWords")} aside={t("rn.optional")} rows={3} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} />
      {save.failed}
    </Sheet>
  );
}
