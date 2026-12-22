/**
 * The field to answer in. Its words are kept on this device from the first letter until the answer is in; a refusal stands
 * under it and the words stay.
 */
import { useRef, useState, type ReactNode } from "react";

import { Btn } from "../../../../components/ui.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { pictureWordsOf, type Row } from "../../../../data/core/rows.ts";
import { draftKey, readDraft } from "../../../../data/talk/drafts.ts";
import { cardsNamed, MOST_NAMES } from "../../../../data/talk/names.ts";
import type { People } from "../../../../data/talk/people.ts";
import { send } from "../../../../data/talk/send.ts";
import type { Trouble } from "../../../../data/talk/trouble.ts";
import { PICTURE_TYPES, pictureProblem } from "../../../../data/talk/upload.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { signInThen } from "../../../../state/app.ts";
import { NameList, useNaming } from "./Naming.tsx";
import { Chooser, ShotList } from "./ShotList.tsx";
import { useTrouble } from "./trouble-words.ts";
import { useDraft } from "./useDraft.ts";
import { useSaid } from "./useSaid.ts";
import { useShots } from "./useShots.ts";
import { WordBox } from "./WordBox.tsx";

export const MOST_LETTERS = 5000;
export interface AnswerBoxProps {
  port: MemberPort;
  me: string;
  people: People;
  post: { id: string; spaceId: string };
  /** The answer it answers. */
  under?: string | null;
  label: string;
  placeholder?: string;
  /** The post is not there any more: the words can still be taken along. */
  onGone?: (text: string) => void;
  onSent: (id: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  aside?: ReactNode;
}
export function AnswerBox({ port, me, people, post, under = null, label, placeholder, onGone, onSent, onCancel, autoFocus, aside }: AnswerBoxProps) {
  const { t } = useI18n();
  const words = useTrouble();
  const key = draftKey(me, under === null ? `answer:${post.id}` : `answer:${post.id}:${under}`);
  const { draft, change, clear } = useDraft(key);
  const shots = useShots(port, "write_answer", "picture", 1, pictureProblem, [], draft.said);
  useSaid(shots, 0, change);
  const box = useRef<HTMLTextAreaElement>(null);
  const naming = useNaming(box, people, (body) => change({ body }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode | null>(null);
  const text = draft.body;
  const empty = text.trim() === "" && shots.shots.length === 0;
  const submit = async () => {
    if (busy || empty || !shots.ready) return;
    setBusy(true);
    setError(null);
    const body = text.trim();
    const values: Row = { space_id: post.spaceId, post_id: post.id, ...(under === null ? {} : { answers_id: under }), ...(body === "" ? {} : { body }), ...(shots.values[0] === undefined ? {} : { picture: shots.values[0], picture_words: pictureWordsOf(shots.words) }) };
    const sent = await send(port, { key, draft: { ...draft, tried: readDraft(key).tried ?? draft.tried }, door: "write_answer", values, mentions: cardsNamed(body, people.named, me).slice(0, MOST_NAMES).map((id) => ({ space_id: post.spaceId, profile_id: id })) });
    setBusy(false);
    if (sent.ok) {
      clear();
      shots.clear();
      onSent(sent.id);
      return;
    }
    if (sent.trouble === "elsewhere") return;
    const trouble: Trouble = sent.trouble;
    if (trouble.kind === "signin") signInThen("post", post.id);
    if ((trouble.kind === "gone" || trouble.kind === "shut") && onGone !== undefined) onGone(text);
    setError(trouble.kind === "offline" || trouble.kind === "other" ? t("tk.notSent") : words(trouble));
  };
  return (
    <form
      className="col tk-answer"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <WordBox
        box={box} label={label} rows={3} maxLength={MOST_LETTERS} placeholder={placeholder} value={text} autoFocus={autoFocus}
        error={error} hint={text.length > MOST_LETTERS - 200 ? t("tk.lettersLeft", { n: MOST_LETTERS - text.length }) : undefined}
        onChange={(e) => { change({ body: e.target.value }); naming.look(); }} onClick={naming.look} onKeyUp={naming.look}
      />
      <NameList port={port} people={people} naming={naming} hint={t("wr.namesHint", { n: MOST_NAMES })} />
      <ShotList port={port} shots={shots} pictures />
      <div className="row wrap between tk-acts">
        <span className="row wrap" style={{ gap: 4 }}>
          <Chooser label={t("tk.addPicture")} icon="image" accept={PICTURE_TYPES} multiple={false} kind="quiet" disabled={shots.shots.length > 0} onFiles={shots.add} />
          {aside}
        </span>
        <span className="row">
          {onCancel !== undefined ? <Btn kind="quiet" onClick={onCancel}>{t("tk.leaveIt")}</Btn> : null}
          <Btn type="submit" kind="primary" busy={busy} disabled={empty || !shots.ready}>{error !== null ? t("common.tryAgain") : t("tk.answer")}</Btn>
        </span>
      </div>
    </form>
  );
}
