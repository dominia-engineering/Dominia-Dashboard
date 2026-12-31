import { ApiError } from '../shared/api-error';
import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';
import type { SampleData, SettingVersion } from './types';

/** A few of the real settings, from each group. `today` is the value when nothing is saved. */
export const SETTINGS = [
  { key: 'features.contests', group: 'Features', name: 'Contests', description: 'Players can contest a territory of someone else.', today: 'On' },
  { key: 'features.chat', group: 'Features', name: 'Chat', description: 'Players can send chat messages.', today: 'On' },
  { key: 'flags.streaks', group: 'Screens and rules', name: 'Streaks', description: 'Counts and shows daily streaks.', today: 'Off' },
  {
    key: 'economy.claim_gold_cost',
    group: 'Prices and rewards',
    name: 'Claim cost in Gold',
    description: 'What a claim costs, by the size of the territory.',
    today: 'Small 10, medium 25, large 60, epic 120',
  },
] as const;

export interface SettingView {
  key: string;
  group: string;
  name: string;
  description: string;
  value: string;
  source: 'override' | 'saved' | 'today';
  version: number;
  changedAt: number | null;
  changedBy: string | null;
}

export type HistoryEntry = Omit<SettingVersion, 'key' | 'requestId'>;

const HISTORY_SHOWN = 500;

/** The newest version of a setting, if anything was saved. */
export const newestVersion = (data: SampleData, key: string): SettingVersion | undefined =>
  data.settingVersions.findLast((version) => version.key === key);

/** Only whether FLAG_OVERRIDES is set, never what is in it. It wins over a saved value. */
export function listSettings(): Promise<{ overridesSet: boolean; settings: SettingView[] }> {
  return respond('page data', () => {
    const data = read();
    requireRole(data, ['Owner', 'Operations']);
    return {
      overridesSet: data.overrides !== null,
      settings: SETTINGS.map(({ today, ...setting }) => {
        const saved = newestVersion(data, setting.key);
        const override = data.overrides?.[setting.key];
        return {
          ...setting,
          value: override ?? saved?.newValue ?? today,
          source: override !== undefined ? 'override' : saved ? 'saved' : 'today',
          version: saved?.version ?? 0,
          changedAt: saved?.changedAt ?? null,
          changedBy: saved?.changedBy ?? null,
        };
      }),
    };
  });
}

/** Newest first. */
export function listHistory(key: string): Promise<HistoryEntry[]> {
  return respond('page data', () => {
    const data = read();
    requireRole(data, ['Owner', 'Operations']);
    if (!SETTINGS.some((setting) => setting.key === key)) throw new ApiError('not-found', 'This setting does not exist.');
    if (showEmpty()) return [];
    return data.settingVersions
      .filter((version) => version.key === key)
      .map(({ version, oldValue, newValue, reason, changedBy, changedAt, undoesVersion }) => ({
        version, oldValue, newValue, reason, changedBy, changedAt, undoesVersion,
      }))
      .toReversed()
      .slice(0, HISTORY_SHOWN);
  });
}
