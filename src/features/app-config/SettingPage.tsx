import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { hasCode } from '../../shared/api-error';
import { fullTime } from '../../shared/format-time';
import { Callout, Facts, Help, PageHeader, Panel, Tag } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table, TimeCell } from '../../shared/ui/Table';
import { useLoad, type Loaded } from '../../shared/use-load';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './app-config.module.css';
import type { Setting, SettingVersion } from './types';
import { lastChange, SOURCE } from './wording';

const COLUMNS = ['Version', 'When', 'Asked by', 'Old value', 'New value', 'Reason'].map((label) => ({ label }));

/** One setting with every change that was saved. */
export function SettingPage() {
  const { key = '' } = useParams();
  const config = useLoad(api.getAppConfig, api.onConfigChange);
  const history = useLoad(
    useCallback(() => api.listHistory(key), [key]),
    api.onConfigChange,
  );
  const setting = config.status === 'ready' ? config.data.settings.find((item) => item.key === key) : undefined;
  const isUnknown = history.status === 'error' && hasCode(history.error, 'not-found');

  let title = setting?.name ?? 'Setting';
  if (!isUnknown && config.status === 'loading') title = 'Loading';
  return (
    <>
      <PageHeader
        section="App config"
        title={title}
        {...(setting && { help: setting.description })}
        back={{ to: '/app-config', label: 'Back to App config' }}
      />
      {isUnknown ? (
        <EmptyMessage title="No such setting" why="This setting does not exist any more, or the address is wrong." />
      ) : (
        <>
          {config.status === 'error' && (
            <ErrorMessage what="This setting did not load" changed="Nothing changed." onRetry={config.retry} />
          )}
          {setting && <ValueNow setting={setting} />}
          <History history={history} />
        </>
      )}
    </>
  );
}

function ValueNow({ setting }: { setting: Setting }) {
  const now = useNow();
  return (
    <>
      {setting.source === 'override' && (
        <Callout title="Warning: FLAG_OVERRIDES decides this value" role="status">
          <Help>This server setting wins over a saved value. Only the technical team can change it.</Help>
        </Callout>
      )}
      <Panel title="Current setting">
        <Facts
          items={[
            ['Value', setting.value],
            ['Comes from', <Tag key="source">{SOURCE[setting.source]}</Tag>],
            ['Last change', lastChange(setting, now)],
          ]}
        />
        {setting.version > 0 && <Help>The game does not use saved values yet.</Help>}
      </Panel>
    </>
  );
}

function History({ history }: { history: Loaded<SettingVersion[]> }) {
  const now = useNow();
  const versions = history.status === 'ready' ? history.data : [];

  let message = null;
  if (history.status === 'loading') message = <LoadingMessage />;
  else if (history.status === 'error') {
    message = <ErrorMessage what="The history did not load" changed="Nothing changed." onRetry={history.retry} />;
  } else if (versions.length === 0) {
    message = <EmptyMessage title="No changes yet" why="Nothing was ever saved for this setting. Every change is written here." />;
  }

  return (
    <>
      <Table label="History" title="History" columns={COLUMNS} message={message}>
        {versions.map((item) => (
          <tr key={item.version}>
            <td>{item.version}</td>
            <TimeCell>{fullTime(item.changedAt, now)}</TimeCell>
            <th scope="row">{item.changedBy}</th>
            <td className={styles.old}>{item.oldValue}</td>
            <td>
              {item.newValue}
              {item.undoesVersion !== null && (
                <>
                  <br />
                  <Help>Undoes version {item.undoesVersion}</Help>
                </>
              )}
            </td>
            <td className={styles.reason}>{item.reason}</td>
          </tr>
        ))}
      </Table>
      {versions.length >= api.MOST_VERSIONS && <Help>This page shows the newest {versions.length} changes.</Help>}
    </>
  );
}
