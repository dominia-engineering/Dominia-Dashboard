/** Searching territories and asking for another name. The request itself is in other-requests.ts. */
import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { MAY_ASK, requestOtherChange, waitsFor, type OtherRequestView } from './other-requests';
import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';
import type { Territory } from './types';

const SHOWN = 50;

export interface FoundTerritory extends Omit<Territory, 'renamedBy'> {
  isWaiting: boolean;
}

/** Names that contain the text, those that start with it first. */
export function searchTerritories(search: string | null): Promise<FoundTerritory[]> {
  return respond('page data', () => {
    const data = read();
    requireRole(data, MAY_ASK);
    const { min, max } = LIMITS.territorySearch;
    const typed = (search ?? '').trim().toLowerCase();
    if (typed.length < min || typed.length > max) throw new ApiError('invalid', `Type ${min} to ${max} characters to search.`);
    if (showEmpty()) return [];
    const startsLater = ({ name }: Territory) => (name.toLowerCase().startsWith(typed) ? 0 : 1);
    return data.territories
      .filter(({ name }) => name.toLowerCase().includes(typed))
      .sort((a, b) => startsLater(a) - startsLater(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      .slice(0, SHOWN)
      .map(({ id, name, city, district }) => ({
        id, name, city, district, isWaiting: waitsFor(data, { area: 'Territory names', key: id }),
      }));
  });
}

/** The real backend checks the shape of the body before anything else. */
export async function renameTerritory(id: string, { name, reason }: { name: string; reason: string }): Promise<OtherRequestView> {
  if (typeof name !== 'string') throw new ApiError('invalid', 'The field "name" is not valid.');
  if (typeof reason !== 'string' || reason.length > LIMITS.maxReasonLength) throw new ApiError('invalid', 'The field "reason" is not valid.');
  return requestOtherChange({ area: 'Territory names', key: id, value: name, reason });
}
