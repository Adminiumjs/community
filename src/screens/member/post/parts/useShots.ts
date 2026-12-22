/** Pictures and files on their way to a post: looked at, sent one after the other, and taken out again. */
import { useCallback, useEffect, useRef, useState } from "react";

import { Refused, type Door, type MemberPort } from "../../../../data/core/port.ts";
import { type Said } from "../../../../data/talk/drafts.ts";
import { readyFor, type NotTaken, type Taking } from "../../../../data/talk/upload.ts";

export interface Shot {
  key: string;
  name: string;
  /** To look at, for a picture chosen here. */
  preview: string | null;
  /** What to write into the column; null while it is not there. */
  value: string | null;
  state: "waiting" | "going" | "there" | "failed";
  file: File | null;
  /** What it shows, for people who can't see it. */
  words: string;
}
let counter = 0;
export function useShots(port: MemberPort, door: Door, column: string, most: number, taking: Taking, start: readonly { id: string; name: string | null; words?: string }[] = [], kept: readonly Said[] = []) {
  const [shots, setShots] = useState<Shot[]>(() => start.map((f) => ({ key: `held:${f.id}`, name: f.name ?? "", preview: null, value: f.id, state: "there", file: null, words: kept.find((s) => s.of === f.id)?.words ?? f.words ?? "" })));
  // Said before a reload, about pictures that have to be chosen again: they go to the next ones, in their order.
  const [later, setLater] = useState<readonly string[]>(() => kept.filter((s) => s.of === null).map((s) => s.words));
  const [problems, setProblems] = useState<(NotTaken & { name: string })[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const urls = useRef<string[]>([]);
  const now = useRef(shots);
  now.current = shots;
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const next = shots.find((s) => s.state === "waiting");
  const going = shots.some((s) => s.state === "going");
  useEffect(() => {
    if (next === undefined || going || next.file === null) return;
    const { key, file, name } = next;
    const set = (more: Partial<Shot>) => setShots((all) => all.map((s) => (s.key === key ? { ...s, ...more } : s)));
    const here = () => now.current.find((s) => s.key === key);
    set({ state: "going" });
    const send = async () => {
      const ready = await readyFor(taking, file);
      const shot = here();
      // Taken out while it was made ready: it doesn't go up at all.
      if (shot === undefined) return;
      if ("file" in ready) {
        const value = await port.upload(door, column, ready.file, name);
        set({ value, state: "there" });
        return;
      }
      setShots((all) => all.filter((s) => s.key !== key));
      setProblems((all) => [...all, { ...ready.wrong, name }]);
      // What was said about it waits for the picture that comes instead.
      if (shot.words.trim() !== "") setLater((all) => [shot.words, ...all]);
    };
    send().catch(
      (error: unknown) => {
        set({ state: "failed" });
        if (error instanceof Refused && error.status < 500 && error.status !== 429 && error.status !== 401) setProblems((all) => [...all, { why: "kind", name }]);
      },
    );
  }, [next, going, port, door, column, taking]);

  const add = useCallback((files: readonly File[]) => {
    const bad: (NotTaken & { name: string })[] = [];
    setTooMany(false);
    const good: Shot[] = [];
    for (const file of files) {
      const wrong = taking.problem(file);
      if (wrong !== null) {
        bad.push({ ...wrong, name: file.name });
        continue;
      }
      const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      if (preview !== null) urls.current.push(preview);
      good.push({ key: `new:${String((counter += 1))}`, name: file.name, preview, value: null, state: "waiting", file, words: later[good.length] ?? "" });
    }
    setProblems(bad);
    setLater(later.slice(good.length));
    setShots((all) => {
      if (all.length + good.length > most) setTooMany(true);
      return [...all, ...good].slice(0, most);
    });
  }, [most, taking, later]);
  return {
    shots, problems, tooMany, add,
    remove: (key: string) => setShots((all) => all.filter((s) => s.key !== key)),
    again: (key: string) => setShots((all) => all.map((s) => (s.key === key ? { ...s, state: "waiting" } : s))),
    describe: (key: string, words: string) => setShots((all) => all.map((s) => (s.key === key ? { ...s, words } : s))),
    /** One place towards the start (-1) or the end (1). */
    move: (key: string, by: -1 | 1) => setShots((all) => {
      const i = all.findIndex((s) => s.key === key);
      const to = i + by;
      if (i < 0 || to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[i], next[to]] = [next[to]!, next[i]!];
      return next;
    }),
    clear: () => { setShots([]); setLater([]); },
    /** Every one is there, or none is asked for. */
    ready: shots.every((s) => s.state === "there"),
    /** What was said, in the order of `values`, and what is for the draft. */
    words: shots.flatMap((s) => (s.value === null ? [] : [s.words])),
    said: [...shots.map((s): Said => ({ of: s.key.startsWith("held:") ? s.value : null, words: s.words })), ...later.map((words): Said => ({ of: null, words }))],
    values: shots.flatMap((s) => (s.value === null ? [] : [s.value])),
  };
}
export type Shots = ReturnType<typeof useShots>;
