/** One's own account: the card others see, which e-mails come, the language, whom one hid, one's data, and leaving. */
import { useState } from "react";

import { WEEKLY_MAIL } from "../../../app/features.ts";
import type { MemberScreenProps } from "../../../app/screens.ts";
import { useFile } from "../../../components/Pictures.tsx";
import { Loading, Offline } from "../../../components/States.tsx";
import { Avatar, Btn, SelectField, Switch } from "../../../components/ui.tsx";
import { PersonPicture } from "../../../components/people.tsx";
import { readCards } from "../../../data/core/cards.ts";
import { isIn, type Community, type Me } from "../../../data/core/community.ts";
import type { MemberPort } from "../../../data/core/port.ts";
import { endDevice, MAILS, readAccount, readDevices, setMail, type MailKind, type Mine } from "../../../data/join/account.ts";
import { readHeld, stands } from "../../../data/join/membership.ts";
import { readTeam } from "../../../data/join/offer.ts";
import { readHidden, showPerson } from "../../../data/talk/hidden.ts";
import { readMyCard } from "../../../data/talk/members.ts";
import { troubleOf } from "../../../data/talk/trouble.ts";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../../../i18n/locale.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { say, signOut } from "../../../state/app.ts";
import { useAsync } from "../../../state/useAsync.ts";
import { EditCard } from "../members/EditCard.tsx";
import { useTrouble } from "../post/parts/trouble-words.ts";
import { useNames } from "../../visitor/pay/parts/useNames.ts";
import { Delete } from "./parts/Delete.tsx";
import { DownloadData } from "./parts/DownloadData.tsx";
import { useStep } from "./parts/useStep.ts";
import { Hub, Part, You } from "./parts/You.tsx";

export default function Account({ port, community, me }: MemberScreenProps) {
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  const read = useAsync(async () => {
    const [mine, card, held, team] = await Promise.all([readAccount(port), readMyCard(port).catch(() => null), readHeld(port).catch(() => []), readTeam(port).catch(() => [])]);
    return { mine, card, level: held.find((h) => stands(h.mine))?.name ?? null, team };
  }, [port, me?.id, me?.card?.name]);
  useStep(leaving ? "leaving" : "account");
  const names = useNames(read.status === "ready" ? read.value.team : []);
  if (me === null) return null;
  if (leaving) return <You me={me} on="account"><Delete port={port} me={me} onKeep={() => setLeaving(false)} /></You>;
  const { mine, card, level } = read.status === "ready" ? read.value : { mine: null, card: null, level: null };
  const inside = isIn(me);
  return (
    <You me={me} on="account" aside={<><Speaks port={port} me={me} community={community} />{inside ? <HiddenPeople port={port} /> : null}<SignedIn port={port} /></>}>
      <div className="only-phone"><div className="row" style={{ gap: 16 }}>
        <Face port={port} me={me} size={84} />
        <div><p className="h1 jn-mid jn-name" dir="auto">{card?.name ?? me.name ?? t("nav.you")}</p>{card === null || card.place === "" ? null : <p className="mu" dir="auto">{card.place}</p>}</div>
      </div></div>
      <h1 className="h1 jn-wide">{t("jn.account")}</h1>
      <Hub me={me} level={level ?? (inside && community.freeJoining ? t("jn.free") : null)} />
      {read.status === "error" ? <Offline onRetry={read.reload} /> : read.status === "loading" ? <Loading /> : (
        <>
          <CardLine port={port} me={me} card={card} onSaved={read.reload} />
          {mine === null || !inside ? null : <Mails port={port} mine={mine} names={names.or} weekly={community.weekly} />}
        </>
      )}
      <Part title={t("jn.yourData")}>
        <p>{t("jn.yourDataSub")}</p>
        <div className="row wrap">
          <DownloadData port={port} />
          <Btn kind="danger" onClick={() => setLeaving(true)}>{t("jn.deleteAccount")}</Btn>
        </div>
      </Part>
      <div className="only-phone"><Btn kind="quiet" icon="log-out" style={{ marginInlineStart: -12 }} onClick={() => void signOut(false)}>{t("jn.signOut")}</Btn></div>
    </You>
  );
}
function Face({ port, me, size }: { port: MemberPort; me: Me; size: number }) {
  const picture = useFile(port, me.card?.picture == null ? null : { door: "my_card", rowId: me.card.id, column: "picture" });
  return <Avatar name={me.card?.name ?? me.name} picture={picture} size={size} />;
}
function CardLine({ port, me, card, onSaved }: { port: MemberPort; me: Me; card: Awaited<ReturnType<typeof readMyCard>>; onSaved: () => void }) {
  const { t } = useI18n();
  const [edits, setEdits] = useState(false);
  return (
    <section className="row wrap" style={{ gap: 18 }}>
      <Face port={port} me={me} size={72} />
      <div style={{ flex: "1 1 180px", minWidth: 0 }}><p className="b" dir="auto">{card?.name ?? me.name}</p><p className="mu" style={{ overflowWrap: "anywhere" }}><bdi>{me.email}</bdi></p></div>
      {card === null ? null : <Btn icon="pencil" onClick={() => setEdits(true)}>{t("jn.editCard")}</Btn>}
      {edits && card !== null ? <EditCard port={port} card={card} onClose={(changed) => { setEdits(false); if (changed) onSaved(); }} /> : null}
    </section>
  );
}
const MAIL_WORDS = { reply_mails: ["jn.mReplies", "jn.mRepliesSub"], mention_mails: ["jn.mMentions", "jn.mMentionsSub"], announce_mails: ["jn.mNews", "jn.mNewsSub"], event_mails: ["jn.mEvents", "jn.mEventsSub"], recording_mails: ["jn.mFilms", "jn.mFilmsSub"], weekly_ok: ["jn.mWeek", "jn.mWeekSub"] } as const;
function Mails({ port, mine, names, weekly }: { port: MemberPort; mine: Mine; names: string; weekly: boolean }) {
  const { t } = useI18n();
  const words = useTrouble();
  const [mails, setMails] = useState(mine.mails);
  const [busy, setBusy] = useState<MailKind | null>(null);
  const flip = async (kind: MailKind, on: boolean) => {
    setBusy(kind);
    setMails((m) => ({ ...m, [kind]: on }));
    try {
      await setMail(port, mine.id, kind, on);
    } catch (cause) {
      setMails((m) => ({ ...m, [kind]: !on }));
      say(words(troubleOf(cause, port.now())));
    }
    setBusy(null);
  };
  return (
    <Part title={t("jn.mails")}>
      <div>
        {MAILS.filter((k) => k !== "weekly_ok" || (weekly && WEEKLY_MAIL)).map((k) => <Switch key={k} checked={mails[k]} disabled={busy === k} onChange={(on) => void flip(k, on)} label={t(MAIL_WORDS[k][0])} sub={t(MAIL_WORDS[k][1], { names })} />)}
      </div>
      <p className="s mu">{t("jn.mailsAlways")}</p>
    </Part>
  );
}
/** The language of the pages and of the e-mails. Times are the community's own everywhere, and that is said here. */
function Speaks({ port, me, community }: { port: MemberPort; me: Me; community: Community }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const pick = async (value: string) => {
    const language = value as Language;
    await setLanguage(language, true);
    await port.change("me", me.id, { language }).catch((cause: unknown) => say(words(troubleOf(cause, port.now()))));
  };
  return (
    <Part title={t("jn.languageTime")}>
      <SelectField label={t("common.language")} value={locale} onPick={(v) => void pick(v)} options={LANGUAGES.map((l) => ({ value: l, label: NATIVE[l] }))} hint={t("jn.languageHint")} />
      <p className="s mu">{t("jn.clock", { name: community.name, zone: f.zone.replace(/_/g, " ") })}</p>
    </Part>
  );
}
function HiddenPeople({ port }: { port: MemberPort }) {
  const { t } = useI18n();
  const words = useTrouble();
  const read = useAsync(async () => {
    const [hidden, cards] = await Promise.all([readHidden(port), readCards(port)]);
    return [...hidden.keys()].map((id) => ({ id, person: cards.of({ person_id: id }) }));
  }, [port]);
  if (read.status !== "ready" || read.value.length === 0) return null;
  const show = async (id: string) => {
    await showPerson(port, id).then(read.reload, (cause: unknown) => say(words(troubleOf(cause, port.now()))));
  };
  return (
    <Part title={t("jn.hiddenPeople")}>
      <ul className="col">
        {read.value.map(({ id, person }) => {
          const name = person.name ?? t("person.former");
          return <li key={id} className="row"><PersonPicture port={port} person={person} size={40} /><span className="b grow" dir="auto">{name}</span><Btn aria-label={t("jn.showAgainName", { name })} onClick={() => void show(id)}>{t("jn.showAgain")}</Btn></li>;
        })}
      </ul>
    </Part>
  );
}
function SignedIn({ port }: { port: MemberPort }) {
  const { t } = useI18n();
  const f = useFormat();
  const words = useTrouble();
  const read = useAsync(() => readDevices(port), [port]);
  const devices = read.status === "ready" ? read.value : [];
  const end = (id: string) => endDevice(port, id).then(read.reload, (cause: unknown) => say(words(troubleOf(cause, port.now()))));
  const [busy, setBusy] = useState(false);
  const everywhere = async () => {
    setBusy(true);
    await signOut(true).catch(() => say(t("tk.other")));
    setBusy(false);
  };
  return (
    <Part title={t("jn.signedIn")}>
      {devices.length === 0 ? <p>{t("jn.signedInSub")}</p> : (
        <ul className="jn-rows">
          {devices.map((d) => {
            const name = d.label ?? t("jn.someDevice");
            return (
              <li key={d.id} className="row">
                <div className="grow"><p className="b">{d.current ? t("jn.thisDevice") : <bdi>{name}</bdi>}</p><p className="s mu">{d.current ? t("jn.now") : f.when(new Date(d.lastUsedAt).toISOString())}</p></div>
                {d.current ? null : <Btn aria-label={t("jn.endDevice", { device: name })} onClick={() => void end(d.id)}>{t("jn.signOut")}</Btn>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="row wrap">
        <Btn busy={busy} onClick={() => void everywhere()}>{t("jn.signOutAll")}</Btn>
        <span className="not-phone"><Btn kind="quiet" icon="log-out" onClick={() => void signOut(false)}>{t("jn.signOut")}</Btn></span>
      </div>
    </Part>
  );
}
