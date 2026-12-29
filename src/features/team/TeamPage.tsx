import { Link, useLocation } from 'react-router-dom';
import { daysLeft, shortTime, timeLeft } from '../../shared/format-time';
import { ButtonLink } from '../../shared/ui/Button';
import { Callout, Help, PageHeader, Tag } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { EndCell, Table, TimeCell } from '../../shared/ui/Table';
import { useLoad } from '../../shared/use-load';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './team.module.css';
import type { StaffRow } from './types';

const COLUMNS = [
  { label: 'Name' },
  { label: 'Role' },
  { label: 'Status' },
  { label: 'Last sign-in' },
  { label: 'Action', end: true },
];

function lastSignIn(row: StaffRow, now: number): string {
  if (row.isYou) return 'Now';
  if ((row.status === 'Invite sent' || row.status === 'Invite not sent') && row.linkExpiresAt) return `Expires in ${timeLeft(row.linkExpiresAt, now)}`;
  return row.lastSignInAt === null ? 'Not yet' : shortTime(row.lastSignInAt, now);
}

function accessCheckTitle(dueAt: number, now: number): string {
  const days = daysLeft(dueAt, now);
  if (days === 0) return 'Monthly access check: due now';
  return `Monthly access check: due in ${days === 1 ? '1 day' : `${days} days`}`;
}

export function TeamPage() {
  const team = useLoad(api.listTeam, api.onTeamChange);
  const { state } = useLocation();
  const sent = (state as { sent?: unknown } | null)?.sent;
  const now = useNow();

  let message = null;
  if (team.status === 'loading') message = <LoadingMessage />;
  else if (team.status === 'error') {
    message = <ErrorMessage what="The team list did not load" changed="Nothing changed." onRetry={team.retry} />;
  } else if (team.data.staff.length === 0) {
    message = <EmptyMessage title="Nobody here yet" why="People appear here after an Owner invites them." />;
  }

  return (
    <>
      <PageHeader
        section="Team"
        title="Team"
        help="People who work on Dominia, their roles and access"
        action={
          <ButtonLink main to="/team/invite">
            Invite person
          </ButtonLink>
        }
      />
      {typeof sent === 'string' && (
        <Callout title={sent} role="status">
          <Help>A second Owner must approve it before anything changes.</Help>
        </Callout>
      )}
      <Table label="Staff list" columns={COLUMNS} message={message}>
        {team.status === 'ready' && team.data.staff.map((row) => <Row key={row.id ?? row.name} row={row} now={now} />)}
      </Table>
      <Callout title={team.status === 'ready' ? accessCheckTitle(team.data.accessCheckDueAt, now) : 'Monthly access check'}>
        <Help>An Owner checks that everyone here still needs access.</Help>
      </Callout>
    </>
  );
}

function Row({ row, now }: { row: StaffRow; now: number }) {
  return (
    <tr>
      <th scope="row">
        {row.id ? (
          <Link className={styles.name} to={`/team/people/${row.id}`}>
            {row.name}
          </Link>
        ) : (
          row.name
        )}
      </th>
      <td>{row.role}</td>
      <td>
        <Tag>{row.status}</Tag>
      </td>
      <TimeCell>{lastSignIn(row, now)}</TimeCell>
      <EndCell>
        {row.isYou && 'You'}
        {!row.isYou && row.id && row.status !== 'Waiting for approval' && (
          <ButtonLink small to={`/team/people/${row.id}/remove-access`} aria-label={`Remove access for ${row.name}`}>
            Remove access
          </ButtonLink>
        )}
      </EndCell>
    </tr>
  );
}
