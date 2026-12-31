/**
 * Stands in for the real backend in tests, and only there: nothing in the app may import it.
 * It enforces every rule itself. http.ts lets it answer the same calls as the real one.
 */
export { subscribe } from './store';
export { confirmCode, getSession, keepSessionActive, signOut } from './sessions';
export type { SessionInfo } from './sessions';
export { acceptInvite, finishLinking, finishSignIn, linkAuthenticator, openInvite, signIn } from './sign-in';
export type { InviteDetails, NextStep } from './sign-in';
export type { Proof } from './credentials';
export { approveRequest, declineRequest, listRequests, requestUndo, withdrawRequest } from './approvals';
export { requestTeamChange, sendEmail } from './requests';
export type { NewTeamRequest, RequestView } from './requests';
export { requestOtherChange } from './other-requests';
export type { NewOtherRequest, OtherRequestView } from './other-requests';
export { listHistory, listSettings } from './settings';
export { listAuditEntries } from './audit';
export type { AuditEntry } from './types';
export { renameTerritory, searchTerritories } from './territories';
export { getPerson, listTeam } from './team';
export type { PersonDetails, StaffRow, StaffStatus, TeamList } from './team';
