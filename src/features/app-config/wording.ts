import { fullTime } from '../../shared/format-time';
import type { Setting } from './types';

/** Where a value comes from, in a word or two. */
export const SOURCE: Record<Setting['source'], string> = {
  override: 'FLAG_OVERRIDES',
  saved: 'Saved',
  today: 'Firebase or code',
};

export function lastChange({ changedAt, changedBy }: Setting, now: number): string {
  return changedAt === null ? 'Never changed here' : `${fullTime(changedAt, now)}, asked by ${changedBy}`;
}
