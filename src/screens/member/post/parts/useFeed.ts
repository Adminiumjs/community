/** The posts a page shows: read in pages, looked at again once a minute, and never one of a space that is not theirs any more. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Space } from "../../../../data/core/community.ts";
import type { MemberPort } from "../../../../data/core/port.ts";
import type { Row } from "../../../../data/core/rows.ts";
import { dropFeed, EMPTY_FEED, isLeftOver, isNew, keepFeed, keptFeed, lookAgain, readOn, spaceOf, type Feed } from "../../../../data/talk/feed.ts";
import { byHidden, type Hidden } from "../../../../data/talk/hidden.ts";
import { refreshMe } from "../../../../state/app.ts";
import { useAsOf } from "./useAsOf.ts";
import { useMinute } from "./useMinute.ts";

export interface FeedView {
  /** The ones to show, newest first. */
  rows: Row[];
  /** Everything read, for counting and for looking a post up. */
  all: Row[];
  loading: boolean;
  /** Nothing could be read at all. */
  failed: boolean;
  /** The line broke since: what stands here is from then. */
  asOf: number | null;
  more: boolean;
  older: () => void;
  busy: boolean;
  /** Came since the page was opened. */
  fresh: number;
  showFresh: () => void;
  /** Looks again now, as it does each minute: after somebody wrote. */
  again: () => void;
  reload: () => void;
}
interface Want { spaceId?: string; keep?: (row: Row) => boolean; n?: number; /** Read at least down to here, so what is new can be counted. */ since?: string | null; poll?: boolean }

/** One and the same list: a page that reads something for the posts must not read again at every drawing. */
const NOTHING: Row[] = [];

export function useFeed(port: MemberPort, spaces: readonly Space[], hidden: Hidden, { spaceId, keep, n = 10, since = null, poll = true }: Want = {}): FeedView {
  const [feed, setFeed] = useState<Feed | null>(() => keptFeed(port));
  const [fresh, setFresh] = useState<Row[]>([]);
  const [shown, setShown] = useState(n);
  const [failed, setFailed] = useState(false);
  const { asOf, good, bad } = useAsOf(port);
  const [busy, setBusy] = useState(false);
  const held = useMemo(() => new Set(spaces.filter((s) => s.lacks === null).map((s) => s.id)), [spaces]);
  const wanted = useCallback((r: Row) => held.has(spaceOf(r)) && (spaceId === undefined || spaceOf(r) === spaceId) && !byHidden(hidden, r) && !isLeftOver(r) && (keep === undefined || keep(r)), [held, spaceId, hidden, keep]);
  const want = useRef(wanted);
  want.current = wanted;

  const take = useCallback((next: Feed) => {
    good();
    setFailed(false);
    keepFeed(port, next);
    setFeed(next);
  }, [port, good]);
  const lost = useCallback((error: unknown) => {
    if (!bad(error)) return;
    dropFeed(port);
    setFeed(null);
    setFresh([]);
    setFailed(true);
  }, [port, bad]);
  const read = useCallback(async (from: Feed | null, count: number) => {
    setBusy(true);
    try {
      let next = from;
      if (next !== null && next.rows.length > 0) {
        const look = await lookAgain(port, next);
        next = { ...look.feed, rows: [...look.fresh, ...look.feed.rows], read: look.feed.read + look.fresh.length };
      }
      const have = next?.rows.filter((r) => want.current(r)).length ?? 0;
      next = await readOn(port, next ?? EMPTY_FEED, (r) => want.current(r), Math.max(0, count - have));
      // So that "48 new" is all of them, as far as a page or two reach.
      if (since !== null && next.more && next.rows.length > 0 && isNew(next.rows.at(-1)!, since)) next = await readOn(port, next, () => true, 49, 1);
      take(next);
    } catch (error) {
      if (from === null) setFailed(true);
      lost(error);
    } finally {
      setBusy(false);
    }
  }, [port, since, take, lost]);
  useEffect(() => {
    setShown(n);
    setFresh([]);
    void read(keptFeed(port), n + 1);
  }, [port, spaceId, n, read]);

  useMinute(async () => {
    if (feed === null) return;
    try {
      const look = await lookAgain(port, feed, 20);
      if (feed.rows.length > 0 && look.feed.rows.length === 0 && look.fresh.length === 0) {
        // Everything gone at once: a level ended, or somebody was shut out. Ask who they are now.
        await refreshMe();
      }
      take(look.feed);
      setFresh(look.fresh.filter((r) => want.current(r)));
    } catch (error) {
      lost(error);
      throw error;
    }
  }, poll);

  const rows = useMemo(() => (feed?.rows ?? []).filter(wanted), [feed, wanted]);
  return {
    rows: rows.slice(0, shown),
    all: feed?.rows ?? NOTHING,
    loading: feed === null && !failed,
    failed: feed === null && failed,
    asOf,
    more: rows.length > shown || (feed?.more ?? false),
    busy,
    older: () => {
      const next = shown + n;
      setShown(next);
      if (rows.length <= next && feed !== null && feed.more) void read(feed, next + 1);
    },
    fresh: fresh.length,
    showFresh: () => {
      if (feed === null) return;
      take({ ...feed, rows: [...fresh, ...feed.rows], read: feed.read + fresh.length });
      setShown((s) => s + fresh.length);
      setFresh([]);
    },
    again: () => {
      if (feed === null) return;
      // Nothing is lost when it fails: the next minute looks again.
      void lookAgain(port, feed, 20).then((look) => { take(look.feed); setFresh(look.fresh.filter((r) => want.current(r))); }, () => undefined);
    },
    reload: () => {
      dropFeed(port);
      setFailed(false);
      void read(null, shown + 1);
    },
  };
}
