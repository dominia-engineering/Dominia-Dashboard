/**
 * Stands in for the real backend, and is the only part to replace when that exists.
 * It enforces every rule itself. The screens only make the rules easy to follow.
 */
import './console';

export { subscribe } from './store';
export { confirmCode, getSession, keepSessionActive, signOut } from './sessions';
export type { SessionInfo } from './sessions';
export { acceptInvite, finishLinking, finishSignIn, linkAuthenticator, openInvite, signIn } from './sign-in';
export type { InviteDetails, NextStep } from './sign-in';
export type { Proof } from './credentials';
export { approveRequest, declineRequest, listRequests, requestTeamChange, requestUndo, withdrawRequest } from './requests';
export type { NewTeamRequest, RequestView } from './requests';
export { listAuditEntries } from './audit';
export type { AuditEntry } from './types';
export { getPerson, listTeam } from './team';
export type { PersonDetails, StaffRow, StaffStatus, TeamList } from './team';
