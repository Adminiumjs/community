/**
 * What stands above the community in the demo and is no part of it: whose eyes it is seen through, the stories, a new start;
 * under it the story on show. And the made-up payment page.
 *
 * Demo build only.
 */
import type { ReactNode } from "react";

import { Sheet } from "../components/Sheet.tsx";
import { Avatar, Btn, Facts, Icon, IconBtn, type IconName } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { formatFor } from "../i18n/format.ts";
import { SAMPLE_ZONE } from "../data/sample/harbour.ts";
import { useTeam } from "../staff/state.ts";
import { say, useApp } from "../state/app.ts";
import { answerPayment, asMember, asNewcomer, asTeam, memberName, nameOf, newcomerName, sideNow, skipTo, stage, startOver, teamName, tellStory, theWorld, useStage, when, type Paying } from "./stage.ts";
import { MEMBERS, STORIES, storyOf, type MemberId, type Side, type Story, type TeamId } from "./stories.ts";
import { demoWord, type DemoWord } from "./words.ts";

export function useDemoWords(): (key: DemoWord, values?: Record<string, string>) => string {
  const { locale } = useI18n();
  return (key, values) => demoWord(locale, key, values);
}
const firstOf = (name: string): string => name.split(" ")[0]!;

/** Around everything of the demo's own: the app's look, its light and its reading direction. */
export function Own({ className, children }: { className?: string; children: ReactNode }) {
  const { locale, dir } = useI18n();
  const theme = useApp((s) => s.theme);
  return (
    <div className={`com dm ${className ?? ""}`} data-theme={theme} dir={dir} lang={locale}>
      {children}
    </div>
  );
}
interface Who { name: string; role: string; /** Nobody yet: a sign instead of a name's letters. */ visitor: boolean; key: string }
/** Whoever the page is seen by now: on the members' side, whoever its own sign-in says. */
function useWho(): Who {
  const w = useDemoWords();
  const eyes = useStage((s) => s.eyes);
  const me = useApp((s) => s.me);
  if (eyes.side === "team") return { name: teamName(eyes.id), role: w(`demo.do.${eyes.id}`), visitor: false, key: eyes.id };
  if (me === null) return { name: w("demo.visitor"), role: w("demo.do.visitor"), visitor: true, key: "visitor" };
  const known = MEMBERS.find((id) => theWorld().idOf(`person:${id}`) === me.id);
  return { name: known !== undefined ? memberName(known) : (me.card?.name ?? me.name ?? me.email ?? ""), role: w(known === undefined ? "demo.do.new" : `demo.do.${known}`), visitor: false, key: known ?? "new" };
}

export function Bar() {
  const w = useDemoWords();
  const eyes = useStage((s) => s.eyes);
  const who = useWho();
  const again = () =>
    void startOver().then(() => say(w("demo.againDone")));
  return (
    <section className="dm-bar" data-side={eyes.side} aria-label={w("demo.bar")}>
      <span className="dm-mark">{w("demo.bar")}</span>
      <button type="button" className="dm-who" aria-haspopup="dialog" aria-label={w("demo.whose", { name: who.name, role: who.role })} onClick={() => stage.set({ open: "who" })}>
        {who.visitor ? <span className="av"><Icon name="eye" size={18} /></span> : <Avatar name={who.name} size={32} />}
        <span className="dm-name">
          <b><bdi>{who.name}</bdi></b>
          <span>{who.role}</span>
        </span>
        <Icon name="chevron-down" size={18} />
      </button>
      <span className="grow" />
      <button type="button" className="dm-act" aria-haspopup="dialog" onClick={() => stage.set({ open: "stories" })}>
        <Icon name="book-open" size={20} />
        <span>{w("demo.stories")}</span>
      </button>
      <button type="button" className="dm-act dm-again" aria-label={w("demo.again")} onClick={again}>
        <Icon name="refresh-cw" size={20} />
        <span aria-hidden="true">{w("demo.again")}</span>
      </button>
    </section>
  );
}

const told = (story: Story, n: 0 | 1): DemoWord => `demo.${story.words ?? story.id}.${n === 0 ? "a" : "b"}` as DemoWord;
const titled = (story: Story): DemoWord => `demo.${story.words ?? story.id}.title` as DemoWord;
const iconOf = (side: Side): IconName => ("team" in side ? "shield-check" : side.as === null ? "eye" : "user-round");
/** The story on show, from the side it is seen, the way to the other side, and the moment worth skipping to. */
function StoryStrip({ story }: { story: Story }) {
  const w = useDemoWords();
  useStage((s) => s.turn);
  const n = sideNow(story.id);
  const other = n === 0 ? 1 : 0;
  const [name, i] = [nameOf(story.sides[other]), STORIES.indexOf(story)];
  const later = story.later?.(theWorld());
  return (
    <section className="dm-strip" aria-label={w(titled(story))}>
      <span className="dm-no" aria-hidden="true">{i + 1}</span>
      <div className="dm-say">
        <b>{w(titled(story))}</b> <span>{w(told(story, n))}</span>
      </div>
      <div className="dm-do">
        <Btn icon="eye" kind="primary" onClick={() => void tellStory(story.id, other)}>{name === null ? w("demo.seeVisitor") : w("demo.see", { name: firstOf(name) })}</Btn>
        {later !== undefined && later > theWorld().now ? <Btn icon="clock" onClick={() => void skipTo(later)}>{w("demo.skip", { when: when(later) })}</Btn> : null}
        <Btn onClick={() => void tellStory(STORIES[(i + 1) % STORIES.length]!.id)}>{w("demo.next")}</Btn>
        <IconBtn icon="x" label={w("demo.close")} onClick={() => stage.set({ story: null })} />
      </div>
    </section>
  );
}
export function Strip() {
  const w = useDemoWords();
  const { story, eyes } = useStage((s) => s);
  const [view, me] = [useApp((s) => s.view), useApp((s) => s.me)];
  const on = storyOf(story);
  // The page waits for a mail that nobody sends.
  const code = eyes.side === "member" && me === null && (view === "signin" || view === "join");
  return (
    <>
      {on !== null ? <StoryStrip story={on} /> : null}
      {code ? <p className="dm-strip dm-code" role="status"><Icon name="info" size={20} /> <span>{w("demo.anyCode")}</span></p> : null}
    </>
  );
}

/** Everybody the community can be looked at as. */
function WhoSheet() {
  const w = useDemoWords();
  const now = useWho().key;
  const one = (key: string, name: string, sub: string, go: () => void, icon?: IconName) => (
    <li key={key}>
      <button type="button" aria-current={now === key ? "true" : undefined} onClick={() => { stage.set({ story: null }); go(); }}>
        {icon === undefined ? <Avatar name={name} size={36} /> : <span className="av" style={{ width: 36, height: 36 }}><Icon name={icon} /></span>}
        <span className="dm-name">
          <b><bdi>{name}</bdi></b>
          <span>{sub}</span>
        </span>
        {now === key ? <Icon name="check" size={20} /> : null}
      </button>
    </li>
  );
  const fresh = newcomerName();
  const member = (id: MemberId) => one(id, memberName(id), w(`demo.do.${id}`), () => void asMember(id));
  const ofTeam = (id: TeamId) => one(id, teamName(id), w(`demo.do.${id}`), () => void asTeam(id));
  return (
    <Sheet title={w("demo.pick.title")} onClose={() => stage.set({ open: null })}>
      <p className="mu">{w("demo.pick.sub")}</p>
      <ul className="dm-people">
        {one("visitor", w("demo.visitor"), w("demo.do.visitor"), () => void asMember(null), "eye")}
        {fresh !== null ? one("new", fresh, w("demo.do.new"), () => void asNewcomer()) : null}
      </ul>
      <h3 className="h3">{w("demo.pick.team")}</h3>
      <ul className="dm-people">{(["mara", "ben"] as const).map(ofTeam)}</ul>
      <h3 className="h3">{w("demo.pick.members")}</h3>
      <ul className="dm-people">{MEMBERS.map(member)}</ul>
    </Sheet>
  );
}
function StoriesSheet() {
  const w = useDemoWords();
  const { story } = useStage((s) => s);
  const as = (side: Side) => (nameOf(side) === null ? w("demo.asVisitor") : w("demo.as", { name: firstOf(nameOf(side)!) }));
  return (
    <Sheet title={w("demo.list.title")} onClose={() => stage.set({ open: null })}>
      <p className="mu">{w("demo.list.sub")}</p>
      <ol className="dm-stories">
        {STORIES.map((s) => (
          <li key={s.id}>
            <Icon name={s.icon} size={24} />
            <div className="grow">
              <b>{w(titled(s))}</b>
              <p className="mu">{w(told(s, 0))}</p>
              <div className="dm-both">
                {([0, 1] as const).map((n) => (
                  <Btn key={n} icon={iconOf(s.sides[n])} aria-current={story === s.id && sideNow(s.id) === n ? "true" : undefined} aria-label={`${w(titled(s))}: ${as(s.sides[n])}`} onClick={() => void tellStory(s.id, n)}>{as(s.sides[n])}</Btn>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
/** In the place of the payment service's own page. */
function PaySheet({ paying }: { paying: Paying }) {
  const w = useDemoWords();
  const { locale } = useI18n();
  const money = (n: number) => formatFor(locale, SAMPLE_ZONE, "EUR").money(n);
  const no = () => answerPayment(false);
  if (paying.what === "card")
    return (
      <Sheet title={w("demo.pay.title")} onClose={no} foot={<Btn kind="primary" onClick={no}>{w("demo.pay.back")}</Btn>}>
        <p>{w("demo.pay.card")}</p>
      </Sheet>
    );
  const then: [string, string][] = paying.what === "order" && paying.today < paying.after ? [[paying.freeDays > 0 ? w("demo.pay.then", { n: String(paying.freeDays) }) : w("demo.pay.later"), money(paying.after)]] : [];
  return (
    <Sheet
      title={w("demo.pay.title")}
      onClose={no}
      foot={
        <>
          <Btn kind="primary" onClick={() => answerPayment(true)}>{w(paying.today === 0 ? "demo.pay.start" : "demo.pay.yes")}</Btn>
          <Btn onClick={no}>{w("demo.pay.no")}</Btn>
        </>
      }
    >
      <p>{w("demo.pay.sub")}</p>
      <Facts rows={[[w("demo.pay.level"), paying.level], [w("demo.pay.today"), money(paying.today)], ...then]} />
    </Sheet>
  );
}
export function Sheets() {
  const { open, paying } = useStage((s) => s);
  useTeam((s) => s.version);
  if (paying !== null) return <PaySheet paying={paying} />;
  return open === "who" ? <WhoSheet /> : open === "stories" ? <StoriesSheet /> : null;
}
