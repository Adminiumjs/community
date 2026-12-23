/** The first time somebody is here: a letter from whoever runs it, one small thing to do, and the next event. */
import { hrefOf } from "../../../app/address.ts";
import { ANSWERS } from "../../../app/features.ts";
import { Byline } from "../../../components/people.tsx";
import { Btn, Go } from "../../../components/ui.tsx";
import type { Me, Space } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { filesOf, num, pictureWords, str, yes, type Row } from "../../../data/core/rows.ts";
import { ANSWERS_DOOR, readAnswers } from "../../../data/talk/answers.ts";
import { isPinned, spaceOf } from "../../../data/talk/feed.ts";
import { firstOf } from "../../../data/talk/names.ts";
import { firstWords } from "../../../data/talk/news.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { go } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { AnswerBox } from "../post/parts/AnswerBox.tsx";
import { WholePictures } from "../post/parts/Pictures.tsx";
import type { Talk } from "../post/parts/useTalk.ts";
import { Words } from "../post/parts/Words.tsx";

/** The team's first pinned post in the space only the team writes in; without one there is no letter. */
export const letterOf = (rows: readonly Row[], spaces: readonly Space[]): Row | undefined => rows.filter((r) => isPinned(r) && yes(r["by_team"]) && spaces.find((s) => s.id === spaceOf(r))?.kind === "announcements").at(-1);
/** What the team asks everybody: its oldest post in a space where members may answer. */
export const askedOf = (rows: readonly Row[], spaces: readonly Space[]): Row | undefined => rows.filter((r) => yes(r["by_team"]) && str(r["title"]) !== null && spaces.find((s) => s.id === spaceOf(r))?.mayAnswer === true && ["talk", "questions"].includes(spaces.find((s) => s.id === spaceOf(r))!.kind)).at(-1);

export function Letter({ port, row, talk }: { port: MemberPort; row: Row; talk: Talk }) {
  const { t } = useI18n();
  const f = useFormat();
  const by = talk.people.of(row);
  const now = new Date(port.now()).toISOString();
  const at = String(row["created_at"]);
  return (
    <article className="card">
      <WholePictures port={port} door="feed" rowId={String(row["id"])} files={filesOf(row["pictures"]).slice(0, 1)} by={by.name ?? t("person.team")} words={pictureWords(row["picture_words"])} />
      <div className="post-body col" style={{ gap: 18 }}>
        {str(row["title"]) === null ? null : <h2 className="h2" dir="auto">{str(row["title"])}</h2>}
        <Words text={str(row["body"]) ?? ""} named={talk.people.named} />
        <Byline port={port} person={by} sub={t("home.wrote", { when: f.dayOf(at) === f.dayOf(now) ? f.time(at) : f.date(at) })} />
      </div>
    </article>
  );
}
/** The one yellow thing of a first visit. */
export function FirstThing({ port, me, spaces, row, talk, onDone }: { port: MemberPort; me: Me; spaces: readonly Space[]; row: Row | undefined; talk: Talk; onDone: () => void }) {
  const { t } = useI18n();
  const id = String(row?.["id"] ?? "");
  const answers = useAsync(async () => (ANSWERS && row !== undefined ? (await readAnswers(port, id, undefined, 3)).rows : []), [port, id]);
  // Whoever has said hello is not asked to again.
  const wrote = useAsync(async () => (await port.page("my_posts", { limit: 1 })).rows.length > 0, [port, me.id]);
  if (ANSWERS && row !== undefined) {
    const by = talk.people.of(row);
    const some = answers.status === "ready" ? answers.value.slice(0, 2) : [];
    return (
      <section className="yellow col" style={{ gap: 14 }}>
        <h2 className="h2" dir="auto"><Go href={hrefOf("post", id)} onGo={() => go("post", id)} className="plain">{str(row["title"])}</Go></h2>
        <p>{(num(row["comments"]) ?? 0) === 0 ? t("home.early") : <>{by.name !== null ? `${t("home.asks", { name: firstOf(by.name)! })} ` : ""}<span dir="auto">{firstWords(row, 120)}</span></>}</p>
        {some.length === 0 ? null : (
          <div className="tk-grid" style={{ gap: 20, gridTemplateColumns: "repeat(auto-fill, minmax(min(200px, 100%), 1fr))" }}>
            {some.map((r) => {
              const who = talk.people.of(r);
              return (
                <div key={String(r["id"])} className="col" style={{ gap: 6 }}>
                  <Byline port={port} person={who} size={32} />
                  <p dir="auto">{firstWords(r, 200)}</p>
                  {str(r["picture"]) !== null ? <WholePictures port={port} door={ANSWERS_DOOR} rowId={String(r["id"])} column="picture" files={[{ id: String(r["id"]) }]} by={who.name ?? t("person.former")} words={pictureWords(r["picture_words"])} /> : null}
                </div>
              );
            })}
          </div>
        )}
        <AnswerBox port={port} me={me.id} people={talk.people} post={{ id, spaceId: spaceOf(row) }} label={t("tk.yourAnswer")} onSent={onDone} />
      </section>
    );
  }
  const space = spaces.find((s) => s.mayPost);
  if (space === undefined || wrote.status === "loading" || (wrote.status === "ready" && wrote.value)) return null;
  return (
    <section className="yellow col">
      <h2 className="h2">{t("home.sayHello")}</h2>
      <p dir="auto">{space.about ?? t("home.sayHelloSub")}</p>
      <Btn kind="ink" className="start" icon="pencil" onClick={() => go("write", space.id)}>{t("home.writeIn", { space: space.name })}</Btn>
    </section>
  );
}
