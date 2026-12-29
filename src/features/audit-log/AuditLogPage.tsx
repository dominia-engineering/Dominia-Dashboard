import { useState } from 'react';
import { fullTime } from '../../shared/format-time';
import { SelectField } from '../../shared/ui/Fields';
import { Help, PageHeader } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table, TimeCell } from '../../shared/ui/Table';
import { useLoad } from '../../shared/use-load';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './audit-log.module.css';

const COLUMNS = ['When', 'Who', 'What', 'Old value', 'New value', 'Reason'].map((label) => ({ label }));
const EVERYONE = 'Everyone';

export function AuditLogPage() {
  const log = useLoad(api.listEntries, api.onNewEntry);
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
      <Help>
        Entries can be added but never changed.
        {entries.length >= api.MOST_ENTRIES && ` This page shows the newest ${api.MOST_ENTRIES}.`}
      </Help>
    </>
  );
}
