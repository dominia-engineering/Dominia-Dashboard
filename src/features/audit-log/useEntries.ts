import { useRef, useState } from 'react';
import { useLoad, type Loaded } from '../../shared/use-load';
import * as api from './api';
import type { AuditEntry } from './types';

type Entries = readonly AuditEntry[];

/** What was on the page when older entries were added, with those. */
interface Opened {
  entries: Entries;
  /** Whether that goes back to the first entry of all. */
  isAll: boolean;
}

/**
 * The newest entries, which load again by themselves, with the older ones that someone opened below them.
 * Entries never change, so the two can be put together wherever they overlap.
 */
export function useEntries() {
  const newest = useLoad(api.listEntries, api.onNewEntry);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [older, setOlder] = useState<'ready' | 'loading' | 'failed'>('ready');
  const busy = useRef(false);

  const newestEntries = newest.status === 'ready' ? newest.data : [];
  const joined = opened && join(newestEntries, opened.entries);
  const entries = joined ?? newestEntries;
  const hasOlder = joined ? !opened.isAll : newestEntries.length >= api.MOST_ENTRIES;
  const log: Loaded<Entries> = newest.status === 'ready' ? { status: 'ready', data: entries } : newest;

  async function showOlder() {
    const last = entries.at(-1);
    if (busy.current || !last) return;
    busy.current = true;
    setOlder('loading');
    try {
      const found = await api.listEntries(last.id);
      setOpened({ entries: [...entries, ...found], isAll: found.length < api.MOST_ENTRIES });
      setOlder('ready');
    } catch {
      setOlder('failed');
    } finally {
      busy.current = false;
    }
  }

  return { log, older, hasOlder, showOlder };
}

/** Null when they do not overlap: then entries in between would be missing without anyone noticing. */
function join(newest: Entries, opened: Entries): Entries | null {
  const last = newest.at(-1);
  const place = opened.findIndex(({ id }) => id === last?.id);
  return place < 0 ? null : [...newest, ...opened.slice(place + 1)];
}
