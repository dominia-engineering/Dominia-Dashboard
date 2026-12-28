import { describe, expect, it } from 'vitest';
import type { Role } from '../shared/roles';
import { featuresFor, landingFor, type Feature } from './feature';
import { FEATURES } from './features';

const feature = (name: string, roles: Role[], landing?: Role[]): Feature => ({
  name,
  section: null,
  icon: 'person',
  route: `/${name.toLowerCase()}`,
  roles,
  ...(landing && { landingFor: landing }),
  load: () => Promise.resolve({ default: () => null }),
});

const staff = feature('Staff', ['Owner']);
const approvals = feature('Approvals', ['Owner', 'Operations'], ['Owner', 'Operations']);

describe('the landing page', () => {
  it('is the first page a role can open when its own landing page does not exist yet', () => {
    expect(landingFor('Owner', [staff])?.name).toBe('Staff');
  });

  it('moves to Approvals once it is added, wherever its line is', () => {
    for (const list of [[staff, approvals], [approvals, staff]]) {
      expect(landingFor('Owner', list)?.name).toBe('Approvals');
      expect(landingFor('Operations', list)?.name).toBe('Approvals');
    }
  });

  it('is nothing for a role without pages, or when the list is empty', () => {
    expect(landingFor('Viewer', [staff, approvals])).toBeNull();
    expect(landingFor('Owner', [])).toBeNull();
  });

  it('never sends a role to a page it cannot open', () => {
    const mistake = feature('Staff', ['Owner'], ['Viewer']);
    expect(landingFor('Viewer', [mistake])).toBeNull();
  });
});

describe('the feature list', () => {
  it('gives each feature its own address', () => {
    expect(new Set(FEATURES.map((item) => item.route)).size).toBe(FEATURES.length);
  });

  it('shows a role only its own features', () => {
    expect(featuresFor('Operations', [staff, approvals])).toEqual([approvals]);
  });
});
