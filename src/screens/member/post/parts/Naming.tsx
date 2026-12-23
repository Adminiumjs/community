/** The names offered while somebody types `@`. Members with a name on their card; whoever may not open the space hears nothing. */
import { useRef, useState, type RefObject } from "react";

import { PersonPicture } from "../../../../components/people.tsx";
import type { MemberPort } from "../../../../data/core/port.ts";
import { matching, typedName } from "../../../../data/talk/names.ts";
import type { People } from "../../../../data/talk/people.ts";
import { useI18n } from "../../../../i18n/index.tsx";

export interface Naming {
  /** Call it after every change and move of the caret. */
  look: () => void;
  /** Puts an `@` where the caret is, and offers names. */
  begin: () => void;
  list: ReturnType<typeof matching>;
  pick: (name: string) => void;
  close: () => void;
}
export function useNaming(box: RefObject<HTMLTextAreaElement | null>, people: People | null, setText: (text: string) => void): Naming {
  // A field nobody has been in yet has its caret at the start, before what was kept: names go to the end then.
  const been = useRef(false);
  const [typed, setTyped] = useState<{ from: number; typed: string } | null>(null);
  const put = (from: number, to: number, words: string) => {
    const el = box.current;
    if (el === null) return;
    setText(el.value.slice(0, from) + words + el.value.slice(to));
    const at = from + words.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at, at);
    });
  };
  const list = typed === null || people === null ? [] : matching(people.named, typed.typed);
  return {
    look: () => {
      been.current = true;
      const el = box.current;
      const now = el === null ? null : typedName(el.value, el.selectionStart);
      if (now !== null) void people?.everybody();
      setTyped(now);
    },
    begin: () => {
      const el = box.current;
      if (el === null) return;
      const [at, to] = been.current ? [el.selectionStart, el.selectionEnd] : [el.value.length, el.value.length];
      been.current = true;
      const gap = at > 0 && !/\s/.test(el.value[at - 1]!) ? " " : "";
      void people?.everybody();
      put(at, to, `${gap}@`);
      setTyped({ from: at + gap.length, typed: "" });
    },
    list,
    pick: (name) => {
      const el = box.current;
      if (el === null || typed === null) return;
      put(typed.from, typed.from + 1 + typed.typed.length, `@${name} `);
      setTyped(null);
    },
    close: () => setTyped(null),
  };
}
export function NameList({ port, people, naming, hint }: { port: MemberPort; people: People | null; naming: Naming; hint: string }) {
  const { t } = useI18n();
  if (naming.list.length === 0 || people === null) return null;
  return (
    <div className="col" style={{ gap: 6 }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); naming.close(); } }}>
      <ul className="tk-names" aria-label={t("wr.names")}>
        {naming.list.map((n) => {
          const person = people.byCard(n.cardId);
          return (
            <li key={n.cardId}>
              <button type="button" onClick={() => naming.pick(n.name)}>
                {person !== null ? <PersonPicture port={port} person={person} size={32} /> : null}
                <bdi>{n.name}</bdi>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="s mu">{hint}</p>
    </div>
  );
}
