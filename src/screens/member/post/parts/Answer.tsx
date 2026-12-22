/** One answer: who, when, the words, and what may be done with it. */
import { useState } from "react";

import { AnswerBox, type AnswerBoxProps } from "./AnswerBox.tsx";
import { WholePictures } from "./Pictures.tsx";
import { PostMenu } from "./PostMenu.tsx";
import type { Talk } from "./useTalk.ts";
import { Words } from "./Words.tsx";
import { LikeButton, Where } from "../../../../components/posts.tsx";
import { Byline } from "../../../../components/people.tsx";
import { Btn, Tag, TextBox } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { idOf, pictureWords, str, yes, type Row } from "../../../../data/core/rows.ts";
import { ANSWERS_DOOR } from "../../../../data/talk/answers.ts";
import { byHidden } from "../../../../data/talk/hidden.ts";
import { firstOf } from "../../../../data/talk/names.ts";
import { mayEdit, mayTakeBack } from "../../../../data/talk/send.ts";
import { takeBackAnswer } from "../../../../data/core/leave.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import { say } from "../../../../state/app.ts";
import { useTrouble } from "./trouble-words.ts";

export const wasEdited = (row: Row): boolean => str(row["edited_at"]) !== null && Date.parse(String(row["edited_at"])) - Date.parse(String(row["created_at"])) > 60_000;
/** "· edited 21:40": the day too, when it was another one. */
export function Edited({ row }: { row: Row }) {
  const { t } = useI18n();
  const f = useFormat();
  if (!wasEdited(row)) return null;
  const [made, at] = [String(row["created_at"]), String(row["edited_at"])];
  return <> · {t("pt.edited", { when: f.dayOf(made) === f.dayOf(at) ? f.time(at) : f.when(at) })}</>;
}

export interface AnswerProps {
  port: MemberPort;
  row: Row;
  talk: Talk;
  me: string;
  showLikes: boolean;
  editHours: number;
  helped: boolean;
  /** The author of the question says what helped; pressed again it is taken off. */
  onHelped?: () => void;
  /** Absent: answers are not theirs to give here. */
  answer?: Omit<AnswerBoxProps, "under" | "label" | "onSent"> & { onSent: () => void };
  onChanged: () => void;
}
export function Answer({ port, row, talk, me, showLikes, editHours, helped, onHelped, answer, onChanged }: AnswerProps) {
  const { t } = useI18n();
  const words = useTrouble();
  const [answering, setAnswering] = useState(false);
  const [once, setOnce] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = String(row["id"]);
  const by = talk.people.of(row);
  const own = !yes(row["by_team"]) && idOf(row["person_id"]) === me;
  const body = str(row["body"]);
  if (byHidden(talk.hidden, row) && !once)
    return <p className="row wrap mu"><span>{t("pt.fromHidden")}</span><Btn kind="quiet" onClick={() => setOnce(true)}>{t("pt.showOnce")}</Btn></p>;
  const door = own ? "my_answers" : ANSWERS_DOOR;
  const save = async () => {
    setBusy(true);
    try {
      await port.change("change_answer", id, { body: edit!.trim() });
      setEdit(null);
      onChanged();
    } catch (error) {
      const trouble = troubleOf(error, port.now());
      say(trouble.kind === "shut" || trouble.kind === "gone" ? t("wr.tooLate") : words(trouble));
    }
    setBusy(false);
  };
  return (
    <article className="col tk-said" style={{ gap: 8 }} id={`a-${id}`}>
      <Byline
        port={port} person={by} size={36} sub={<><Where port={port} at={String(row["created_at"])} /><Edited row={row} /></>}
        aside={
          <PostMenu
            port={port} about={{ target: "comment", id, spaceId: idOf(row["space_id"]) ?? "" }} postId={idOf(row["post_id"]) ?? ""} name={by.name} own={own} team={by.team} editHours={editHours}
            {...(own && mayEdit(row, editHours, port.now()) && talk.like !== undefined ? { onEdit: () => setEdit(body ?? "") } : {})}
            {...(own && mayTakeBack(row) && talk.like !== undefined ? { onTakeBack: async () => { await takeBackAnswer(port, id).then(onChanged, (error: unknown) => say(words(troubleOf(error, port.now())))); } } : {})}
            {...(!own && !by.team && by.cardId !== null && by.name !== null ? { onHide: async () => { await talk.hide(by.cardId!); say(t("pt.hidden", { name: by.name! })); } } : {})}
          />
        }
      />
      <div className="col" style={{ gap: 8 }}>
      {helped ? <span><Tag tone="pos">{t("pt.helped")}</Tag></span> : null}
      {edit !== null ? (
        <form className="col" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <TextBox label={t("tk.yourAnswer")} value={edit} maxLength={5000} onChange={(e) => setEdit(e.target.value)} />
          <span className="row"><Btn type="submit" kind="primary" busy={busy} disabled={edit.trim() === ""}>{t("wr.save")}</Btn><Btn kind="quiet" onClick={() => setEdit(null)}>{t("tk.leaveIt")}</Btn></span>
        </form>
      ) : body !== null ? <Words text={body} named={talk.people.named} /> : null}
      {str(row["picture"]) !== null ? <WholePictures port={port} door={door} rowId={id} column="picture" files={[{ id }]} by={by.name ?? t("person.former")} words={pictureWords(row["picture_words"])} /> : null}
      <div className="post-acts">
        {answer !== undefined ? <Btn kind="quiet" icon="reply" aria-expanded={answering} onClick={() => setAnswering(!answering)}>{t("tk.answer")}</Btn> : null}
        <LikeButton count={talk.likesOf("comment", row)} on={talk.liked("comment", id)} shown={showLikes} {...(talk.like === undefined ? {} : { onPress: () => talk.like!("comment", row) })} />
        {onHelped !== undefined ? <Btn kind="quiet" icon="circle-check" aria-pressed={helped} onClick={onHelped}>{t("pt.helped")}</Btn> : null}
      </div>
      {answering && answer !== undefined ? <AnswerBox {...answer} under={id} autoFocus label={t("tk.answerTo", { name: firstOf(by.name) ?? t("person.former") })} onCancel={() => setAnswering(false)} onSent={() => { setAnswering(false); answer.onSent(); }} /> : null}
      </div>
    </article>
  );
}
