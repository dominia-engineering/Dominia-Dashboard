/** Every App config call to the backend. Settings are only read. For a territory you can ask for a new name. */
import { change, get, onRefresh } from '../../shared/api-client';
import type { AppConfig, RenameRequest, SettingVersion, Territory } from './types';

/** The backend sends at most this many changes of a setting, the newest first. */
export const MOST_VERSIONS = 500;

export const getAppConfig = (): Promise<AppConfig> => get('/app-config');
export const listHistory = (key: string): Promise<SettingVersion[]> => get(`/app-config/${encodeURIComponent(key)}/history`);
export const onConfigChange = onRefresh;

/** The backend finds at most this many territories, those that start with the text first. */
export const MOST_TERRITORIES = 50;

export const searchTerritories = (text: string): Promise<Territory[]> => get(`/territories?search=${encodeURIComponent(text)}`);

/** Asks for another name. Nothing changes until another person, an Owner, approves. */
export const askForName = (id: string, name: string, reason: string): Promise<RenameRequest> =>
  change(`/territories/${encodeURIComponent(id)}/rename`, { name, reason });
