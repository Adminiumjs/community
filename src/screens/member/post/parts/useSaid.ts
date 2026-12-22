/** What was said about the pictures, and how many there are, kept with the words of the same draft: once something changed, not before. */
import { useEffect, useRef } from "react";

import type { Draft } from "../../../../data/talk/drafts.ts";
import type { Shots } from "./useShots.ts";

export function useSaid(pictures: Shots, files: number, change: (more: Partial<Draft>) => void): void {
  const now = JSON.stringify([pictures.said.some((s) => s.words.trim() !== "") ? pictures.said : [], pictures.shots.length + files]);
  const last = useRef(now);
  useEffect(() => {
    if (last.current === now) return;
    last.current = now;
    const [said, count] = JSON.parse(now) as [Draft["said"], number];
    change({ said, files: count });
  }, [now, change]);
}
