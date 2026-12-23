/**
 * A page that changes in place: the button that was pressed is gone, and with it the place on the page. Whoever listens or
 * uses the keyboard goes on from the new headline; everybody sees it from the top.
 */
import { useEffect, useRef } from "react";

/** `step` names what the page shows now; null while it is still loading. */
export function useStep(step: string | null): void {
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (step === null || step === before.current) return;
    const first = before.current === null;
    before.current = step;
    const at = document.activeElement;
    if (first || (at !== null && at !== document.body)) return;
    const title = document.querySelector<HTMLElement>("main h1");
    if (title === null) return;
    title.tabIndex = -1;
    title.style.outline = "none";
    title.focus({ preventScroll: true });
    if (title.getBoundingClientRect().top < 0) title.scrollIntoView({ block: "center" });
  }, [step]);
}
