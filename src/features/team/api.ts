/** Every Team call to the backend. Replace the bodies when the real backend exists. */
import * as backend from '../../sample-backend';
import type { PersonDetails, Team, TeamChange } from './types';

export const listTeam = (): Promise<Team> => backend.listTeam();
export const getPerson = (id: string): Promise<PersonDetails> => backend.getPerson(id);
export const onTeamChange = (listener: () => void): (() => void) => backend.subscribe(listener);

/** Sends the change for approval. It takes effect only when another Owner approves it. */
export async function sendForApproval(change: TeamChange): Promise<void> {
  await backend.requestTeamChange(change);
}
