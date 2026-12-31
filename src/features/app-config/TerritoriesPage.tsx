import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LIMITS } from '../../shared/limits';
import { Button, ButtonLink } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/Fields';
import { Actions, Callout, Help, PageHeader, Stack, Tag } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table } from '../../shared/ui/Table';
import ui from '../../shared/ui/ui.module.css';
import { useLoad, type Loaded } from '../../shared/use-load';
import * as api from './api';
import styles from './app-config.module.css';
import { RenameForm } from './RenameForm';
import type { RenameRequest, Territory } from './types';

const COLUMNS = ['Territory', 'City', 'District'].map((label) => ({ label }));
const { min, max } = LIMITS.territorySearch;
/** How long to wait after the last key before searching. */
const TYPING_MS = 300;

/** Search for a territory, choose it and ask for another name. */
export function TerritoriesPage() {
  const page = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Territory | null>(null);
  const [sent, setSent] = useState<RenameRequest | null>(null);
  const typed = text.trim();
  const found = useSearch(typed);
  // The name can change while the form is open.
  const latest = (found.status === 'ready' && found.data.find(({ id }) => id === chosen?.id)) || chosen;

  function backToSearch() {
    setChosen(null);
    setSent(null);
    requestAnimationFrame(() => page.current?.querySelector('input')?.focus());
  }

  return (
    <>
      <PageHeader
        section="App config"
        title="Territory names"
        help="Find a territory and ask for a new name. An Owner decides."
        back={{ to: '/app-config', label: 'Back to App config' }}
      />
      <div ref={page}>
        {!chosen || !latest ? (
          <Stack>
            <TextField
              label="Search for a territory"
              type="search"
              autoComplete="off"
              maxLength={max}
              help={`Type at least ${min} characters of its name.`}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Results typed={typed} found={found} onChoose={setChosen} />
          </Stack>
        ) : (
          <section className={`${ui.panel} ${ui.stack}`} aria-label="New name">
            {sent ? (
              <Sent request={sent} onBack={backToSearch} />
            ) : chosen.isWaiting ? (
              <AlreadyWaiting territory={chosen} onBack={backToSearch} />
            ) : (
              <>
                <StartHeading>Rename {latest.name}</StartHeading>
                <RenameForm territory={latest} onSent={setSent} onCancel={backToSearch} />
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}

/** Searches once the typing stops. useLoad drops an answer that belongs to an older text. */
function useSearch(typed: string): Loaded<Territory[]> {
  const [searched, setSearched] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearched(typed), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const found = useLoad(
    useCallback(() => (searched.length < min ? Promise.resolve([]) : api.searchTerritories(searched)), [searched]),
    api.onConfigChange,
  );
  return typed === searched ? found : { status: 'loading' };
}

interface ResultsProps {
  typed: string;
  found: Loaded<Territory[]>;
  onChoose: (territory: Territory) => void;
}

function Results({ typed, found, onChoose }: ResultsProps) {
  const territories = found.status === 'ready' ? found.data : [];

  let message = null;
  if (typed.length < min) message = <EmptyMessage title="Nothing searched yet" why="The territories that fit appear here." />;
  else if (found.status === 'loading') message = <LoadingMessage />;
  else if (found.status === 'error') {
    message = <ErrorMessage what="The search did not work" changed="Nothing changed." onRetry={found.retry} />;
  } else if (territories.length === 0) {
    message = (
      <div role="status">
        <EmptyMessage title="Nothing found" why={`No territory has “${typed}” in its name.`} />
      </div>
    );
  }

  return (
    <>
      <Table label="Territories" columns={COLUMNS} message={message}>
        {territories.map((territory) => (
          <tr key={territory.id}>
            <th scope="row">
              <button type="button" className={`${styles.pick} ${styles.name}`} onClick={() => onChoose(territory)}>
                {territory.name}
              </button>
              {territory.isWaiting && <Tag>New name waiting</Tag>}
            </th>
            <td className={styles.place}>{territory.city}</td>
            <td className={styles.place}>{territory.district ?? 'No district'}</td>
          </tr>
        ))}
      </Table>
      {!message && (
        <div role="status">
          <Help>
            {territories.length >= api.MOST_TERRITORIES
              ? `Only the first ${territories.length} are shown. Type more of the name to find others.`
              : `${territories.length} found.`}
          </Help>
        </div>
      )}
    </>
  );
}

function AlreadyWaiting({ territory, onBack }: { territory: Territory; onBack: () => void }) {
  return (
    <>
      <StartHeading>{territory.name}</StartHeading>
      <Callout title="A new name is already waiting for approval">
        <Help>Only one can wait for each territory. You can see it in Approvals.</Help>
      </Callout>
      <Next onBack={onBack} />
    </>
  );
}

function Sent({ request, onBack }: { request: RenameRequest; onBack: () => void }) {
  return (
    <>
      <StartHeading>Sent for approval</StartHeading>
      <Callout title={`You asked to rename ${request.oldValue} to ${request.newValue}`} role="status">
        <Help>Nothing changes until another person, an Owner, approves.</Help>
      </Callout>
      <Next onBack={onBack} />
    </>
  );
}

const Next = ({ onBack }: { onBack: () => void }) => (
  <Actions>
    <ButtonLink main to="/approvals">
      Open Approvals
    </ButtonLink>
    <Button onClick={onBack}>Back to the search</Button>
  </Actions>
);

/** What was pressed is gone, so keyboard users continue here. */
function StartHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <h2 ref={heading} tabIndex={-1} className={styles.start}>
      {children}
    </h2>
  );
}
