/** What is being written, in step with what this device keeps: another tab that sent it empties this one. */
import { useCallback, useEffect, useRef, useState } from "react";

import { keepDraft, NO_DRAFT, readDraft, type Draft } from "../../../../data/talk/drafts.ts";

export function useDraft(key: string, start?: Draft): { draft: Draft; change: (more: Partial<Draft>) => void; clear: () => void; /** Something was kept from before. */ found: boolean } {
  const [found] = useState(() => readDraft(key) !== NO_DRAFT);
  const [draft, setDraft] = useState<Draft>(() => (found ? readDraft(key) : (start ?? NO_DRAFT)));
  const now = useRef(draft);
  now.current = draft;
  useEffect(() => {
    const told = (e: StorageEvent) => {
      // Sent in another tab: `send` says so with the last one's mark, and empties the draft. The same words here go too.
      if (e.key !== key || e.newValue !== null || e.oldValue === null) return;
      const gone = JSON.parse(e.oldValue) as Draft;
      if (gone.body === now.current.body && gone.title === now.current.title) setDraft(NO_DRAFT);
    };
    window.addEventListener("storage", told);
    return () => window.removeEventListener("storage", told);
  }, [key]);
  const change = useCallback((more: Partial<Draft>) => {
    // Other words are another post: what was tried before does not count for them.
    const words = "body" in more || "title" in more || "spaceId" in more || "film" in more;
    const next = { ...now.current, ...(words ? { tried: null } : {}), ...more };
    now.current = next;
    keepDraft(key, next);
    setDraft(next);
  }, [key]);
  const clear = useCallback(() => {
    now.current = NO_DRAFT;
    keepDraft(key, NO_DRAFT);
    setDraft(NO_DRAFT);
  }, [key]);
  return { draft, change, clear, found };
}
