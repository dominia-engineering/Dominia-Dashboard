import type { ComponentType } from 'react';
import { roleIn, type Role } from '../shared/roles';
import type { IconName } from '../shared/ui/Icon';

/** One area of the dashboard. The menu, the routes and the landing page are all built from these. */
export interface Feature {
  name: string;
  /** The menu section it sits in, or null for the top of the menu. */
  section: string | null;
  icon: IconName;
  /** The address of its first page. Everything below that address belongs to it too. */
  route: `/${string}`;
  roles: readonly Role[];
  /** Roles that start here after sign-in. */
  landingFor?: readonly Role[];
  /** Loads its pages, only when someone opens them. */
  load: () => Promise<{ default: ComponentType }>;
  /** A number beside its menu name. The feature draws it, and draws nothing until it knows. */
  badge?: () => Promise<{ default: ComponentType }>;
}

export function featuresFor(role: Role, features: readonly Feature[]): Feature[] {
  return features.filter((feature) => roleIn(role, feature.roles));
}

/** Where a role starts: its chosen landing page, otherwise its first page, otherwise nothing. */
export function landingFor(role: Role, features: readonly Feature[]): Feature | null {
  const open = featuresFor(role, features);
  return open.find((feature) => feature.landingFor?.includes(role)) ?? open[0] ?? null;
}
