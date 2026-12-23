/** A post read whole with its answers, and a form for withdrawing that somebody sent. */
import { useState } from "react";

import { ANSWERS } from "../../../../app/features.ts";
import { Sheet } from "../../../../components/Sheet.tsx";
import { Nothing, Note } from "../../../../components/States.tsx";
import { Btn, Facts, TextBox } from "../../../../components/ui.tsx";
import type { Card } from "../../../../data/run/start.ts";
import { answer, lookedAt, readPost, type Settle } from "../../../../data/run/today.ts";
import { useI18n } from "../../../../i18n/index.tsx";
import { useFormat } from "../../../../i18n/useFormat.tsx";
import type { TeamPort } from "../../../../staff/port.ts";
import { tell } from "../../../../staff/state.ts";
import { Read, TeamPicture, useSave } from "../../settings/parts/shared.tsx";

export function AnswerForm({ port, post, card, name, ink = false, onSent }: { port: TeamPort; post: { id: string; spaceId: string }; card: Card; name: string; ink?: boolean; onSent?: () => void }) {
  const { t } = useI18n();
  const save = useSave();
  const [words, setWords] = useState("");
  const [tried, setTried] = useState(false);
  const press = () => {
    setTried(true);
    if (words.trim() !== "") void save.run(() => answer(port, post, words, card.id), () => { setWords(""); setTried(false); tell(t("rn.answered")); onSent?.(); });
  };
  return (
    <div className="col">
      <TextBox label={t("rn.answerTo", { name })} rows={2} maxLength={5000} value={words} error={tried && words.trim() === "" ? t("rn.errWords") : null} onChange={(e) => setWords(e.target.value)} />
      <Btn kind={ink ? "ink" : "primary"} className="start" busy={save.busy} onClick={press}>{t("rn.answer")}</Btn>
      {save.failed}
    </div>
  );
}
export function PostSheet({ port, id, card, onClose }: { port: TeamPort; id: string; card: Card | null; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <Sheet title={t("rn.aPost")} onClose={onClose}>
      <Read read={() => readPost(port, id)} on={[id]}>
        {(post) =>
          post === null ? <Nothing title={t("state.notFound")}>{t("state.notFoundSub")}</Nothing> : (
            <>
              {post.title === "" ? null : <h3 dir="auto" style={{ fontSize: 26 }}>{post.title}</h3>}
              {post.body === "" ? null : <p dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{post.body}</p>}
              {post.pictures.map((p) => <span key={p.id} className="rn-whole"><TeamPicture port={port} id={p.id} /></span>)}
              <h3 className="b" style={{ fontSize: 19 }}>{post.answers.length === 0 ? t("rn.noAnswer") : t(post.answers.length === 1 ? "rn.oneAnswer" : "rn.someAnswers", { n: post.answers.length })}</h3>
              <ul>{post.answers.map((a) => <li key={a.id} className="rn-line"><p className="s"><b className="b">{a.by ?? t("rn.noName")}</b> <span className="mu">{a.team ? `${t("rn.ofTeam")} · ` : null}{f.when(a.at)}</span></p><p dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.body}</p></li>)}</ul>
              {!ANSWERS ? <Note>{t("rn.answersLater")}</Note> : card === null ? <Note>{t("rn.noCard")}</Note> : <AnswerForm port={port} post={post} card={card} name={t("rn.thisPost")} onSent={onClose} />}
            </>
          )
        }
      </Read>
    </Sheet>
  );
}
/** It counts from the moment it came in. What is to be done stands beside it, and that it was looked at is written down. */
export function WithdrawalSheet({ port, notice: w, onClose }: { port: TeamPort; notice: Settle["withdrawals"][number]; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave();
  return (
    <Sheet title={t("rn.withdrew", { name: w.name })} onClose={onClose} foot={<><Btn kind="primary" large busy={save.busy} onClick={() => void save.run(() => lookedAt(port, w.id), () => { onClose(); tell(t("rn.saved")); })}>{t("rn.wasDone")}</Btn><Btn large onClick={onClose}>{t("rn.notNow")}</Btn></>}>
      <Facts rows={[[t("rn.cameIn"), f.when(w.at)], [t("rn.name"), <bdi key="n">{w.name}</bdi>], [t("rn.email"), <bdi key="e">{w.email}</bdi>], [t("rn.contract"), <bdi key="c">{w.contract}</bdi>], ...(w.which === null ? [] : [[t("rn.whatAbout"), <bdi key="w">{w.which}</bdi>] as const])]} />
      <p>{t("rn.withdrewDo")}</p>
      {save.failed}
    </Sheet>
  );
}
