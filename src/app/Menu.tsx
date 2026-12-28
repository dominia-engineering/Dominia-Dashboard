import { lazy, Suspense, useState, type ComponentType } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useSession } from '../shared/session';
import { Button } from '../shared/ui/Button';
import { Icon } from '../shared/ui/Icon';
import type { Feature } from './feature';
import styles from './shell.module.css';

function sectionsOf(features: readonly Feature[]): [string, Feature[]][] {
  const sections = new Map<string, Feature[]>();
  for (const feature of features) {
    if (feature.section) sections.set(feature.section, [...(sections.get(feature.section) ?? []), feature]);
  }
  return [...sections];
}

const contains = (feature: Feature, path: string) => path === feature.route || path.startsWith(`${feature.route}/`);

/** The left menu. It lists only what the signed-in role can open. */
export function Menu({ features }: { features: readonly Feature[] }) {
  const { person, signOut } = useSession();
  const { pathname } = useLocation();
  const [shownOnPhone, setShownOnPhone] = useState(false);
  const here = features.find((feature) => contains(feature, pathname))?.section ?? null;
  const [choice, setChoice] = useState<{ section: string | null; from: string | null } | null>(null);
  // One section is open at a time. Moving to another section opens that one.
  const open = choice && choice.from === here ? choice.section : here;
  const close = () => setShownOnPhone(false);

  return (
    <nav className={styles.nav} aria-label="Dashboard">
      <div className={styles.brand}>
        <div>
          <span className={styles.logo}>
            DOMINIA<i>.</i>
          </span>
          <small>Staff dashboard</small>
        </div>
        <span className={styles.menuButton}>
          <Button aria-expanded={shownOnPhone} aria-controls="menu-links" onClick={() => setShownOnPhone(!shownOnPhone)}>
            Menu
          </Button>
        </span>
      </div>
      <div id="menu-links" className={shownOnPhone ? `${styles.links} ${styles.linksShown}` : styles.links}>
        <div className={styles.rule} aria-hidden="true" />
        <div className={styles.group}>
          {features
            .filter((feature) => feature.section === null)
            .map((feature) => (
              <MenuLink key={feature.route} feature={feature} onOpen={close} />
            ))}
        </div>
        {sectionsOf(features).map(([section, items]) => (
          <div key={section} className={styles.group}>
            <button
              type="button"
              className={`${styles.item} ${styles.section}`}
              aria-expanded={open === section}
              data-here={(here === section && open !== section) || undefined}
              onClick={() => setChoice({ section: open === section ? null : section, from: here })}
            >
              <span>{section}</span>
              <Icon name="chevron" />
            </button>
            <div className={styles.items} hidden={open !== section}>
              {items.map((feature) => (
                <MenuLink key={feature.route} feature={feature} onOpen={close} />
              ))}
            </div>
          </div>
        ))}
        <footer className={styles.footer}>
          <span className={styles.who}>
            {person.name} ({person.role})
          </span>
          <button type="button" className={styles.signOut} onClick={signOut}>
            Sign out
          </button>
          <small>All names and numbers are samples.</small>
        </footer>
      </div>
    </nav>
  );
}

function MenuLink({ feature, onOpen }: { feature: Feature; onOpen: () => void }) {
  return (
    <NavLink to={feature.route} className={styles.item} onClick={onOpen}>
      <Icon name={feature.icon} />
      <span>{feature.name}</span>{' '}
      {feature.badge && <Badge load={feature.badge} />}
    </NavLink>
  );
}

const NoBadge = () => null;

/** The number is extra: if it cannot load, the menu still works without it. */
function Badge({ load }: { load: () => Promise<{ default: ComponentType }> }) {
  const [Count] = useState(() => lazy(() => load().catch(() => ({ default: NoBadge }))));
  return (
    <span className={styles.badge}>
      <Suspense>
        <Count />
      </Suspense>
    </span>
  );
}
