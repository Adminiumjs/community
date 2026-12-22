/**
 * E-mails that wait for a word Adminium does not have yet (`waits.ts`: readerMails): written here as they will stand in
 * `outbox.ts`, in no manifest until then.
 *
 *   follow     a new answer to a post somebody follows: to every follower but the writer, and only while they may read it
 *   reply, mention, news, event_*, recording   the same e-mails with the words themselves, for whoever may read them
 */
export const WAITING_PRODUCERS: readonly Record<string, unknown>[] = [];
