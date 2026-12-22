/** What somebody wrote, as text: paragraphs as typed, a link to the web, a name. Nothing in it is ever markup. */
import type { ReactNode } from "react";

import { hrefOf } from "../../../../app/address.ts";
import { Go } from "../../../../components/ui.tsx";
import type { Named } from "../../../../data/talk/people.ts";
import { partsOf } from "../../../../data/talk/text.ts";
import { go } from "../../../../state/app.ts";

export const WebLink = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" className={className}>{children}</a>
);
export const Words = ({ text, named = [], className = "tk-words" }: { text: string; named?: readonly Named[]; className?: string }) => (
  <p className={className} dir="auto">
    {partsOf(text, named).map((p, i) =>
      p.kind === "text" ? p.text
        : p.kind === "link" ? <WebLink key={i} href={p.href}><bdi>{p.text}</bdi></WebLink>
          : <Go key={i} href={hrefOf("card", p.cardId)} onGo={() => go("card", p.cardId)} className="plain b"><bdi>{p.text}</bdi></Go>)}
  </p>
);
