export const ROLES = ['Owner', 'Operations', 'Support', 'Moderator', 'Marketing', 'Viewer'] as const;

export type Role = (typeof ROLES)[number];

export function roleIn(role: Role, allowed: readonly Role[]): boolean {
  return allowed.includes(role);
}
