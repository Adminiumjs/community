/** Somebody, wherever they stand: a line over a post, a tile in the list of members. */
import type { ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import type { Person } from "../data/core/cards.ts";
import type { Me } from "../data/core/community.ts";
import type { MemberPort } from "../data/core/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { go } from "../state/app.ts";
import { useFile } from "./Pictures.tsx";
import { Avatar, Go, Tag } from "./ui.tsx";

export function PersonPicture({ port, person, size = 44 }: { port: MemberPort; person: Person; size?: number }) {
  const { picture } = person;
  const file = useFile(port, picture !== null && "cardId" in picture ? { door: "cards", rowId: picture.cardId, column: "picture", small: true } : null);
  return <Avatar name={person.name} picture={picture !== null && "url" in picture ? picture.url : file} size={size} />;
}
/** Whoever is signed in, with their own picture. */
export function OwnPicture({ port, me, size }: { port: MemberPort; me: Me; size: number }) {
  const picture = useFile(port, me.card?.picture == null ? null : { door: "my_card", rowId: me.card.id, column: "picture" });
  return <Avatar name={me.card?.name ?? me.name ?? me.email} picture={picture} size={size} />;
}
export function PersonName({ person }: { person: Person }) {
  const { t } = useI18n();
  const name = <bdi>{person.asked === true ? "…" : person.name ?? t(person.team ? "person.team" : "person.former")}</bdi>;
  return (
    <span className="row wrap" style={{ gap: "4px 8px" }}>
      {person.cardId === null ? <span className="b">{name}</span> : <Go href={hrefOf("card", person.cardId)} onGo={() => go("card", person.cardId)} className="plain b">{name}</Go>}
      {person.team ? <Tag>{t("person.team")}</Tag> : null}
    </span>
  );
}
/** Picture, name, and one line under it: where and when. */
export const Byline = ({ port, person, sub, aside, size = 44 }: { port: MemberPort; person: Person; sub?: ReactNode; aside?: ReactNode; size?: number }) => (
  <div className="row">
    <PersonPicture port={port} person={person} size={size} />
    <div className="grow" style={{ lineHeight: 1.3 }}>
      <PersonName person={person} />
      {sub !== undefined ? <div className="s su">{sub}</div> : null}
    </div>
    {aside}
  </div>
);
export const PersonTile = ({ port, person, about, aside }: { port: MemberPort; person: Person; about?: ReactNode; aside?: ReactNode }) => (
  <article className="person">
    <PersonPicture port={port} person={person} size={52} />
    <div className="grow">
      <PersonName person={person} />
      {about !== undefined ? <div className="s mu" dir="auto">{about}</div> : null}
    </div>
    {aside}
  </article>
);
