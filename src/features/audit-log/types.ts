export interface AuditEntry {
  id: string;
  at: number;
  who: string;
  what: string;
  oldValue: string;
  newValue: string;
  reason: string;
}
