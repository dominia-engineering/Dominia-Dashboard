import { lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth';
import { roleIn } from '../shared/roles';
import { useSession } from '../shared/session';
import { ButtonLink } from '../shared/ui/Button';
import { PageHeader } from '../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../shared/ui/StateMessage';
import { featuresFor, landingFor, type Feature } from './feature';
import { Menu } from './Menu';
import styles from './shell.module.css';

/** Everything behind sign-in. Visitors who are not signed in go to the sign-in page and come back. */
export function StaffArea({ features }: { features: readonly Feature[] }) {
  const { session, failed, refresh } = useAuth();
  const { pathname, search } = useLocation();

  if (!session) {
    return (
      <main className={styles.main}>
        {failed ? (
          <ErrorMessage what="The dashboard did not load" changed="Nothing changed." onRetry={() => void refresh()} />
        ) : (
          <LoadingMessage />
        )}
      </main>
    );
  }
  if (session.state === 'signed-out') {
    const from = session.reason === 'signed-out' ? undefined : pathname + search;
    return <Navigate to="/sign-in" state={{ from }} replace />;
  }
  return <SignedInArea features={features} />;
}

function SignedInArea({ features }: { features: readonly Feature[] }) {
  const { person } = useSession();
  const landing = landingFor(person.role, features);

  return (
    <div className={styles.app}>
      <a className={styles.skip} href="#main">
        Skip to the page
      </a>
      <Menu features={featuresFor(person.role, features)} />
      <main id="main" className={styles.main} tabIndex={-1}>
        <Routes>
          <Route path="/" element={landing ? <Navigate to={landing.route} replace /> : <NoPages />} />
          {features.map((feature) => (
            <Route
              key={feature.route}
              path={`${feature.route}/*`}
              element={roleIn(person.role, feature.roles) ? <FeaturePage key={feature.route} feature={feature} /> : <Blocked landing={landing} />}
            />
          ))}
          <Route path="*" element={<NotFound landing={landing} />} />
        </Routes>
      </main>
    </div>
  );
}

function FeaturePage({ feature }: { feature: Feature }) {
  const [Page] = useState(() => lazy(feature.load));
  return (
    <Suspense fallback={<LoadingMessage />}>
      <Page />
    </Suspense>
  );
}

function NoPages() {
  const { person } = useSession();
  return (
    <>
      <PageHeader section="Dashboard" title="No pages yet" />
      <EmptyMessage
        title={`Nothing for ${person.role} yet`}
        why="You are signed in, but none of the finished pages are for your role. New pages appear in the menu."
      />
    </>
  );
}

const HomeLink = ({ landing }: { landing: Feature | null }) =>
  landing && <ButtonLink to={landing.route}>Go to {landing.name}</ButtonLink>;

function Blocked({ landing }: { landing: Feature | null }) {
  const { person } = useSession();
  return (
    <>
      <PageHeader section="Dashboard" title="You cannot open this page" />
      <EmptyMessage title="Not for your role" why={`You are signed in as ${person.role}. This page is for other roles.`}>
        <HomeLink landing={landing} />
      </EmptyMessage>
    </>
  );
}

function NotFound({ landing }: { landing: Feature | null }) {
  return (
    <>
      <PageHeader section="Dashboard" title="Page not found" />
      <EmptyMessage title="Nothing at this address" why="Check the address, or use the menu.">
        <HomeLink landing={landing} />
      </EmptyMessage>
    </>
  );
}
