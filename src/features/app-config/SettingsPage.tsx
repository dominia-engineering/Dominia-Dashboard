import { Link } from 'react-router-dom';
import { ButtonLink } from '../../shared/ui/Button';
import { Callout, Help, PageHeader, Tag } from '../../shared/ui/Layout';
import { ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table, TimeCell } from '../../shared/ui/Table';
import { useLoad } from '../../shared/use-load';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './app-config.module.css';
import type { Setting } from './types';
import { lastChange, SOURCE } from './wording';

const COLUMNS = ['Setting', 'Value', 'Comes from', 'Last change'].map((label) => ({ label }));

export function SettingsPage() {
  const config = useLoad(api.getAppConfig, api.onConfigChange);
  const settings = config.status === 'ready' ? config.data.settings : [];
  const groups = [...new Set(settings.map((setting) => setting.group))];

  return (
    <>
      <PageHeader
        section="Control"
        title="App config"
        help="The settings of the app and the game, and who changed them"
        action={<ButtonLink to="/app-config/territories">Territory names</ButtonLink>}
      />
      {config.status === 'ready' && config.data.overridesSet && (
        <Callout title="Warning: FLAG_OVERRIDES is set on the server" role="status">
          <Help>
            Values in this server setting win over saved ones. The settings that it decides say FLAG_OVERRIDES under “Comes from”.
            Only the technical team can change it.
          </Help>
        </Callout>
      )}
      <Callout title="Settings are view only for now">
        <Help>
          These are the values today, except those marked Saved: the game does not use saved values yet. No setting can be
          changed here yet. To ask for a new name of a territory, open Territory names.
        </Help>
      </Callout>
      {config.status !== 'ready' && (
        <Table
          label="Settings"
          columns={COLUMNS}
          message={
            config.status === 'loading' ? (
              <LoadingMessage />
            ) : (
              <ErrorMessage what="The settings did not load" changed="Nothing changed." onRetry={config.retry} />
            )
          }
        />
      )}
      {groups.map((group) => (
        <Group key={group} name={group} settings={settings.filter((setting) => setting.group === group)} />
      ))}
      {config.status === 'ready' && (
        <Help>
          “Firebase or code” means that nothing is saved for a setting. Its value comes from Firebase or from the code of the game. A
          build of the app can have its own values built in. This page cannot see those.
        </Help>
      )}
    </>
  );
}

function Group({ name, settings }: { name: string; settings: Setting[] }) {
  const now = useNow();
  return (
    <Table label={name} title={name} columns={COLUMNS}>
      {settings.map((setting) => (
        <tr key={setting.key}>
          <th scope="row" className={styles.setting}>
            <Link className={styles.name} to={`/app-config/${encodeURIComponent(setting.key)}`}>
              {setting.name}
            </Link>
            <br />
            <Help>{setting.description}</Help>
          </th>
          <td className={styles.value}>{setting.value}</td>
          <td>
            <Tag>{SOURCE[setting.source]}</Tag>
          </td>
          <TimeCell>{lastChange(setting, now)}</TimeCell>
        </tr>
      ))}
    </Table>
  );
}
