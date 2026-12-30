/** Every Team call to the backend. */
import { change, get, onRefresh } from '../../shared/api-client';
import type { PersonDetails, Team, TeamChange } from './types';

export const listTeam = (): Promise<Team> => get('/team');
export const getPerson = (id: string): Promise<PersonDetails> => get(`/team/${encodeURIComponent(id)}`);
export const onTeamChange = onRefresh;

/** Sends the change for approval. It takes effect only when another Owner approves it. */
export async function sendForApproval(teamChange: TeamChange): Promise<void> {
  await change('/team/requests', teamChange);
}
