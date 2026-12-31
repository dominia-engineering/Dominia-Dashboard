export interface Setting {
  /** For example "features.chat". */
  key: string;
  group: string;
  name: string;
  description: string;
  /** Text for people: "On", or "Small 10, medium 25, large 60, epic 120". */
  value: string;
  /** What decides the value: FLAG_OVERRIDES, a saved value, or what the backend uses without one. */
  source: 'override' | 'saved' | 'today';
  /** 0 when nothing is saved. Then the next two are null. */
  version: number;
  changedAt: number | null;
  /** Who asked for the change. Who approved it is in Approvals. */
  changedBy: string | null;
}

export interface AppConfig {
  /** Whether the server setting FLAG_OVERRIDES is set, also when it cannot be read. */
  overridesSet: boolean;
  settings: Setting[];
}

/** One saved change. */
export interface SettingVersion {
  version: number;
  oldValue: string;
  newValue: string;
  reason: string;
  changedBy: string;
  changedAt: number;
  /** The version that this one took back. */
  undoesVersion: number | null;
}

export interface Territory {
  id: string;
  name: string;
  city: string;
  district: string | null;
  /** A request for another name waits. */
  isWaiting: boolean;
}

/** The part of the answer that this page shows. The rest is for Approvals. */
export interface RenameRequest {
  /** The name when the request was saved, which can be newer than the one on screen. */
  oldValue: string;
  newValue: string;
}
