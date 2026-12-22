/**
 * The weekly e-mail (`people.weekly_ok`): what was new in the spaces its reader may read, on the community's own day and hour.
 * It waits for the same word as `outbox-waits.ts`; until then nothing sends it, and no page offers to turn it on.
 */
export const DIGEST: Record<string, unknown> | null = null;
