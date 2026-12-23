/** Adminium answers so many requests a minute. Past them a page says "a moment", and not that nobody can be reached. */
let until = 0;
/** It said "too many": for so many seconds, where it says how many. */
export const hurried = (seconds: number | null | undefined, now = Date.now()): void => {
  until = now + Math.min(60, Math.max(5, seconds ?? 20)) * 1000;
};
export const tooFast = (now = Date.now()): boolean => now < until;
