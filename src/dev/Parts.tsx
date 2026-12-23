/**
 * EVERY SHARED PART ON ONE PAGE, drawn from the sample: `?parts&as=jonas`, in the sample build only. What a new screen is put
 * together from is looked at here, in both themes, at every width and in every language; `e2e/visual` photographs it.
 */
import { useEffect, useState } from "react";

import { AnswerField, PostList, type PostProps } from "../components/posts.tsx";
import { PersonTile } from "../components/people.tsx";
import { Shell } from "../components/Shell.tsx";
import { SpaceList } from "../components/SpaceList.tsx";
import { Loading, Note, Nothing, Offline } from "../components/States.tsx";
import { Btn, Card, Check, Chips, Facts, Field, Find, Radio, SelectField, Switch, Table, Tag, TextBox, TextField, YellowPanel } from "../components/ui.tsx";
import { readCards, type Cards } from "../data/core/cards.ts";
import type { MemberPort } from "../data/core/port.ts";
import type { Row } from "../data/core/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { useApp } from "../state/app.ts";

const nothing = () => undefined;

function Page({ port }: { port: MemberPort }) {
  const { spaces } = useApp((s) => s);
  const [held, setHeld] = useState<{ posts: Row[]; cards: Cards } | null>(null);
  const [pick, setPick] = useState("all");
  const [on, setOn] = useState(true);
  const [words, setWords] = useState("");
  useEffect(() => {
    void port.page("feed", { limit: 8 }).then(async ({ rows }) => ({ rows, cards: await readCards(port, rows.map((r) => String(r["card_id"]))) })).then(({ rows, cards }) => setHeld({ posts: rows, cards }));
  }, [port]);
  if (held === null) return <Loading />;
  const posts = held.posts.map((post): PostProps => ({ port, post, by: held.cards.of(post), space: spaces.find((s) => s.id === String(post["space_id"])), liked: false, onLike: nothing, showLikes: true, answers: true }));
  return (
    <>
      <h1 className="h1">Parts</h1>
      <YellowPanel title="What to do next" action={<Btn kind="primary" large>Go on</Btn>}>One a page, never two.</YellowPanel>
      <PostList posts={posts} />
      <AnswerField label="Your answer" onSend={() => Promise.resolve("It was not sent. Try again.")} />
      <Card aria-label="Fields">
        <TextField label="Name" aside="(optional)" hint="A hint under it" defaultValue="Jonas" />
        <TextField label="E-mail" error="This is not an e-mail address." defaultValue="jonas@" />
        <TextBox label="About you" defaultValue="Ink and paper." />
        <SelectField label="Space" value="all" onPick={nothing} options={[{ value: "all", label: "All spaces" }]} />
        <Field label="A field of one's own">{(p) => <input className="in" {...p} />}</Field>
        <Find label="Find somebody" value={words} onChange={setWords} />
        <Check checked={on} onChange={setOn} label="A tick" sub="And what it means" />
        <Check checked={on} onChange={setOn} label="A tick in a box" boxed />
        <Radio name="way" checked onChange={nothing} label="One of several" sub="And what it means" boxed />
        <Radio name="way" checked={false} onChange={nothing} label="Another" boxed />
        <Switch checked={on} onChange={setOn} label="E-mails about answers" sub="At most one an hour" />
        <Chips label="Kind" value={pick} onPick={setPick} options={[{ value: "all", label: "All" }, { value: "question", label: "Questions" }]} />
      </Card>
      <div className="row wrap">
        <Btn kind="primary" icon="send">Send</Btn>
        <Btn>Plain</Btn>
        <Btn kind="quiet">Quiet</Btn>
        <Btn busy>Busy</Btn>
        <Btn disabled>Off</Btn>
        <Tag>Tag</Tag>
        <Tag tone="pos">Good</Tag>
        <Tag tone="warn">Soon</Tag>
        <Tag tone="danger">Late</Tag>
        <Tag draft>Draft</Tag>
      </div>
      <Note title="A note">What it says.</Note>
      <Note tone="pos" icon="check" title="Done">What it says.</Note>
      <Note tone="danger" icon="triangle-alert" title="Wrong">What it says.</Note>
      <Offline onRetry={nothing} />
      <Nothing title="Nothing here yet" action={<Btn>Write the first</Btn>}>What would change it.</Nothing>
      <Facts rows={[["Level", "Harbour"], ["Price", "€19.00 a month"]]} />
      <Table label="Payments" keyOf={(r) => r.id} rows={[{ id: "1", on: "28 December", sum: "€19.00" }]} columns={[{ head: "Day", cell: (r) => r.on }, { head: "Sum", cell: (r) => r.sum, end: true }]} />
      <SpaceList spaces={spaces} active={spaces[0]?.id ?? null} fresh={new Set(spaces.slice(1, 2).map((s) => s.id))} />
      {posts.slice(0, 3).map((p) => <PersonTile key={String(p.post["id"])} port={port} person={p.by} about="Draws harbours." aside={<Btn>Write</Btn>} />)}
    </>
  );
}

export function Parts() {
  const { locale, dir } = useI18n();
  const { port, community, theme } = useApp((s) => s);
  if (port === null) return null;
  return (
    <div className="com" data-side="member" data-theme={theme} data-look={community?.look ?? "sketchbook"} dir={dir} lang={locale}>
      <FormatProvider zone={port.zone} currency={port.currency}>
        <Shell>
          <Page port={port} />
        </Shell>
      </FormatProvider>
    </div>
  );
}
