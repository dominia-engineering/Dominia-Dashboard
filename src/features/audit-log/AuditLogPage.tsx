import { useEffect, useRef, useState } from 'react';
import { fullTime } from '../../shared/format-time';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/Fields';
import { Actions, Help, PageHeader } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table, TimeCell } from '../../shared/ui/Table';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './audit-log.module.css';
import { useEntries } from './useEntries';

const COLUMNS = ['When', 'Who', 'What', 'Old value', 'New value', 'Reason'].map((label) => ({ label }));
const EVERYONE = 'Everyone';

export function AuditLogPage() {
  const { log, older, hasOlder, showOlder } = useEntries();
  const now = useNow();
  const [choice, setChoice] = useState(EVERYONE);
  const entries = log.status === 'ready' ? log.data : [];
  const names = [...new Set(entries.map((entry) => entry.who))].sort();
  const who = names.includes(choice) ? choice : EVERYONE;
  const shown = who === EVERYONE ? entries : entries.filter((entry) => entry.who === who);

  let message = null;
  if (log.status === 'loading') message = <LoadingMessage />;
  else if (log.status === 'error') {
    message = <ErrorMessage what="The audit log did not load" changed="Nothing changed." onRetry={log.retry} />;
  } else if (entries.length === 0) {
    message = <EmptyMessage title="No entries yet" why="Every request and decision is written here." />;
  }

  return (
    <>
      <PageHeader section="Team" title="Audit log" help="Who changed what, when and why" />
      <SelectField label="Who" options={[EVERYONE, ...names]} value={who} onChange={setChoice} />
      <Table label="Audit log" columns={COLUMNS} message={message}>
        {shown.map((entry) => (
          <tr key={entry.id}>
            <TimeCell>{fullTime(entry.at, now)}</TimeCell>
            <th scope="row">{entry.who}</th>
            <td>{entry.what}</td>
            <td className={styles.old}>{entry.oldValue}</td>
            <td>{entry.newValue}</td>
            <td>{entry.reason}</td>
          </tr>
        ))}
      </Table>
      {hasOlder && (
        <Actions>
          <Button aria-disabled={older === 'loading'} onClick={showOlder}>
            {older === 'loading' ? 'Loading' : 'Show older entries'}
          </Button>
          {older === 'failed' && (
            <span role="alert">
              <Help>The older entries did not load. Nothing changed. Try again.</Help>
            </span>
          )}
        </Actions>
      )}
      <Help>Entries can be added but never changed.</Help>
      {entries.length >= api.MOST_ENTRIES && <Extent count={entries.length} hasOlder={hasOlder} />}
    </>
  );
}

/** How far back the page goes, and with it the filter. */
function Extent({ count, hasOlder }: { count: number; hasOlder: boolean }) {
  const line = useRef<HTMLParagraphElement>(null);
  const hadOlder = useRef(hasOlder);

  // The button goes away with the last entries. Whoever pressed it continues here, not at the top of the page.
  useEffect(() => {
    if (hadOlder.current && !hasOlder && document.activeElement === document.body) line.current?.focus();
    hadOlder.current = hasOlder;
  }, [hasOlder]);

  return (
    <p ref={line} role="status" tabIndex={-1} className={styles.extent}>
      <Help>{hasOlder ? `This page shows the newest ${count}. The filter covers only these.` : `This page shows all ${count} entries.`}</Help>
    </p>
  );
}
