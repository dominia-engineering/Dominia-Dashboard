import type { ReactNode } from 'react';
import styles from './ui.module.css';

interface Column {
  label: string;
  end?: boolean;
}

interface TableProps {
  /** Names the table for screen readers. */
  label: string;
  columns: Column[];
  title?: string;
  /** Shown inside the table's frame in place of rows, so the layout stays while loading. */
  message?: ReactNode;
  children?: ReactNode;
}

function classFor(columns: number): string {
  return [styles.table, columns > 3 && styles.tableWide, columns > 5 && styles.tableWidest].filter(Boolean).join(' ');
}

export function Table({ label, columns, title, message, children }: TableProps) {
  return (
    <div className={`${styles.panel} ${styles.panelFlush}`}>
      {title && <h2>{title}</h2>}
      {/* Focusable, so the table can be scrolled with the keyboard on narrow screens. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className={styles.tableScroll} role="region" aria-label={label} tabIndex={0}>
        <table className={classFor(columns.length)}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.label} scope="col" className={column.end ? styles.end : undefined}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {message ? (
              <tr>
                <td colSpan={columns.length}>{message}</td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const TimeCell = ({ children }: { children: ReactNode }) => <td className={styles.time}>{children}</td>;
export const EndCell = ({ children }: { children?: ReactNode }) => <td className={styles.end}>{children}</td>;
