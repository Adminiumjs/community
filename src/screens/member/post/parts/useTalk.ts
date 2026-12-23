/** What every page of posts needs beside the posts: who is who, what I liked, and whom I would rather not see. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Me } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import { idOf, num, type Row } from "../../../../data/core/rows.ts";
import { hidePerson, readHidden, showPerson, type Hidden } from "../../../../data/talk/hidden.ts";
import { likeKey, readLikes, setLike, type Mark, type Marks } from "../../../../data/talk/marks.ts";
import { readPeople, type People } from "../../../../data/talk/people.ts";
import { troubleOf } from "../../../../data/talk/trouble.ts";
import { say } from "../../../../state/app.ts";
import { useTrouble } from "./trouble-words.ts";

export interface Talk {
  people: People;
  hidden: Hidden;
  liked: (target: "post" | "comment", id: string) => boolean;
  likesOf: (target: "post" | "comment", row: Row) => number;
  /** Absent: a paused member reads, and likes nothing. */
  like: ((target: "post" | "comment", row: Row) => void) | undefined;
  /** By their card. */
  hide: (cardId: string) => Promise<void>;
  show: (personId: string) => Promise<void>;
}

/** `null` until it is there; `failed` when it cannot be read. */
export function useTalk(port: MemberPort, me: Me | null): { talk: Talk | null; failed: boolean; reload: () => void } {
  const words = useTrouble();
  const [people, setPeople] = useState<People | null>(null);
  const [marks, setMarks] = useState<Marks>(new Map());
  const [hidden, setHidden] = useState<Hidden>(new Map());
  const [delta, setDelta] = useState<ReadonlyMap<string, number>>(new Map());
  const [failed, setFailed] = useState(false);
  const [n, setN] = useState(0);
  const going = useRef(new Set<string>());
  useEffect(() => {
    let live = true;
    setFailed(false);
    Promise.all([readPeople(port, (p) => live && setPeople(p)), readLikes(port), readHidden(port)]).then(
      ([p, l, h]) => {
        if (!live) return;
        setMarks(l);
        setHidden(h);
        setPeople(p);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [port, n]);
  const writes = me?.standing === "active";
  const talk = useMemo<Talk | null>(() => {
    if (people === null) return null;
    return {
      people,
      hidden,
      liked: (target, id) => marks.get(likeKey(target, id))?.on === true,
      likesOf: (target, row) => Math.max(0, (num(row["likes"]) ?? 0) + (delta.get(likeKey(target, String(row["id"]))) ?? 0)),
      like: !writes ? undefined : (target, row) => {
        const id = String(row["id"]);
        const key = likeKey(target, id);
        if (going.current.has(key)) return;
        going.current.add(key);
        const before: Mark | undefined = marks.get(key);
        const on = before?.on !== true;
        const step = (by: number) => setDelta((d) => new Map(d).set(key, (d.get(key) ?? 0) + by));
        setMarks((m) => new Map(m).set(key, { id: before?.id ?? "", on }));
        step(on ? 1 : -1);
        setLike(port, marks, target, id, idOf(row["space_id"]) ?? "", on).then(
          (mark) => setMarks((m) => new Map(m).set(key, mark)),
          (error: unknown) => {
            setMarks((m) => {
              const back = new Map(m);
              if (before === undefined) back.delete(key);
              else back.set(key, before);
              return back;
            });
            step(on ? -1 : 1);
            say(words(troubleOf(error, port.now())));
          },
        ).finally(() => going.current.delete(key));
      },
      hide: async (cardId) => {
        await hidePerson(port, cardId);
        setHidden(await readHidden(port));
      },
      show: async (personId) => {
        await showPerson(port, personId);
        setHidden(await readHidden(port));
      },
    };
  }, [people, hidden, marks, delta, writes, port, words]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { talk, failed, reload };
}
