import type { ReactNode } from 'react';
import { Button } from './Button';
import { Help } from './Layout';
import styles from './ui.module.css';

/** The empty state: says there is nothing, and why. */
export function EmptyMessage({ title, why, children }: { title: string; why: string; children?: ReactNode }) {
  return (
    <div className={styles.state}>
      <b>{title}</b>
      <Help>{why}</Help>
      {children}
    </div>
  );
}

export function LoadingMessage() {
  return (
    <div className={styles.state} role="status">
      <b>Loading</b>
    </div>
  );
}

/** Says what failed and whether anything changed, and offers Try again. */
export function ErrorMessage({ what, changed, onRetry }: { what: string; changed: string; onRetry: () => void }) {
  return (
    <div className={styles.state} role="alert">
      <b>{what}</b>
      <Help>{changed}</Help>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}
