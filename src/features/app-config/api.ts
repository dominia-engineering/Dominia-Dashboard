/** Every App config call to the backend. Reading is all there is: settings cannot be changed here yet. */
import { get, onRefresh } from '../../shared/api-client';
import type { AppConfig, SettingVersion } from './types';

/** The backend sends at most this many changes of a setting, the newest first. */
export const MOST_VERSIONS = 500;

export const getAppConfig = (): Promise<AppConfig> => get('/app-config');
export const listHistory = (key: string): Promise<SettingVersion[]> => get(`/app-config/${encodeURIComponent(key)}/history`);
export const onConfigChange = onRefresh;
