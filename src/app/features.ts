import type { Feature } from './feature';

/** One line per feature. To remove a feature, delete its line and its folder in src/features. */
export const FEATURES: readonly Feature[] = [
  { name: 'Approvals', section: null, icon: 'check', route: '/approvals', roles: ['Owner', 'Operations'], landingFor: ['Owner', 'Operations'], load: () => import('../features/approvals'), badge: () => import('../features/approvals/WaitingCount') },
  { name: 'App config', section: 'Control', icon: 'sliders', route: '/app-config', roles: ['Owner', 'Operations'], load: () => import('../features/app-config') },
  { name: 'Team', section: 'Team', icon: 'person', route: '/team', roles: ['Owner'], load: () => import('../features/team') },
  { name: 'Audit log', section: 'Team', icon: 'history', route: '/audit-log', roles: ['Owner'], load: () => import('../features/audit-log') },
];
