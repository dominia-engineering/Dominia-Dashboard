import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useLoad, type Loaded } from '../../shared/use-load';
import * as api from './api';
import type { PersonDetails } from './types';

/** The person named in the address. */
export function usePerson(): Loaded<PersonDetails> {
  const { personId = '' } = useParams();
  return useLoad(
    useCallback(() => api.getPerson(personId), [personId]),
    api.onTeamChange,
  );
}
