/** Pictures and files on their way to a post: looked at, sent one after the other, and taken out again. */
import { useCallback, useEffect, useRef, useState } from "react";

import { Refused, type Door, type MemberPort } from "../../../../data/core/port.ts";
import type { NotTaken } from "../../../../data/talk/upload.ts";

export interface Shot {
  key: string;
  name: string;
  /** To look at, for a picture chosen here. */
  preview: string | null;
  /** What to write into the column; null while it is not there. */
  value: string | null;
  state: "waiting" | "going" | "there" | "failed";
  file: File | null;
}
let counter = 0;
export function useShots(port: MemberPort, door: Door, column: string, most: number, problemOf: (file: File) => NotTaken | null, start: readonly { id: string; name: string | null }[] = []) {
  const [shots, setShots] = useState<Shot[]>(() => start.map((f) => ({ key: `held:${f.id}`, name: f.name ?? "", preview: null, value: f.id, state: "there", file: null })));
  const [problems, setProblems] = useState<(NotTaken & { name: string })[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const next = shots.find((s) => s.state === "waiting");
  const going = shots.some((s) => s.state === "going");
  useEffect(() => {
    if (next === undefined || going || next.file === null) return;
    const { key, file, name } = next;
    const set = (more: Partial<Shot>) => setShots((all) => all.map((s) => (s.key === key ? { ...s, ...more } : s)));
    set({ state: "going" });
    port.upload(door, column, file, name).then(
      (value) => set({ value, state: "there" }),
      (error: unknown) => {
        set({ state: "failed" });
        if (error instanceof Refused && error.status < 500 && error.status !== 429 && error.status !== 401) setProblems((all) => [...all, { why: "kind", name }]);
      },
    );
  }, [next, going, port, door, column]);

  const add = useCallback((files: readonly File[]) => {
    const bad: (NotTaken & { name: string })[] = [];
    setTooMany(false);
    const good: Shot[] = [];
    for (const file of files) {
      const wrong = problemOf(file);
      if (wrong !== null) {
        bad.push({ ...wrong, name: file.name });
        continue;
      }
      const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      if (preview !== null) urls.current.push(preview);
      good.push({ key: `new:${String((counter += 1))}`, name: file.name, preview, value: null, state: "waiting", file });
    }
    setProblems(bad);
    setShots((all) => {
      if (all.length + good.length > most) setTooMany(true);
      return [...all, ...good].slice(0, most);
    });
  }, [most, problemOf]);
  return {
    shots, problems, tooMany, add,
    remove: (key: string) => setShots((all) => all.filter((s) => s.key !== key)),
    again: (key: string) => setShots((all) => all.map((s) => (s.key === key ? { ...s, state: "waiting" } : s))),
    /** One place towards the start. */
    earlier: (key: string) => setShots((all) => {
      const i = all.findIndex((s) => s.key === key);
      return i < 1 ? all : [...all.slice(0, i - 1), all[i]!, all[i - 1]!, ...all.slice(i + 1)];
    }),
    clear: () => setShots([]),
    /** Every one is there, or none is asked for. */
    ready: shots.every((s) => s.state === "there"),
    values: shots.flatMap((s) => (s.value === null ? [] : [s.value])),
  };
}
export type Shots = ReturnType<typeof useShots>;
