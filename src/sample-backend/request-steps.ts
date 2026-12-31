import { ApiError } from '../shared/api-error';
import type { OtherRequest, Person, RequestStatus, TeamRequest } from './types';

export function required(value: string, what: string): string {
  const text = value.trim();
  if (!text) throw new ApiError('invalid', `${what} is missing.`);
  return text;
}

export function close(request: TeamRequest | OtherRequest, status: Exclude<RequestStatus, 'waiting'>, person: Person): void {
  request.status = status;
  request.decidedBy = person.name;
  request.decidedAt = Date.now();
}
