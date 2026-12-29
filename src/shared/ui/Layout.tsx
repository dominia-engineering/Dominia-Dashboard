import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { TextLink } from './Button';
import styles from './ui.module.css';

type Children = { children: ReactNode };

export const Help = ({ children, id }: Children & { id?: string }) => (
  <span className={styles.help} id={id}>
    {children}
  </span>
);
export const Label = ({ children }: Children) => <span className={styles.label}>{children}</span>;
export const VisuallyHidden = ({ children }: Children) => <span className={styles.visuallyHidden}>{children}</span>;
export const Stack = ({ children }: Children) => <div className={styles.stack}>{children}</div>;
export const Actions = ({ children }: Children) => <div className={styles.actions}>{children}</div>;
export const Split = ({ children }: Children) => <div className={styles.split}>{children}</div>;
export const Tag = ({ children }: Children) => <span className={styles.tag}>{children}</span>;

export function Panel({ title, children }: Children & { title: string }) {
  return (
    <section className={`${styles.panel} ${styles.stack}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Callout({ title, children, ...rest }: { title: string } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={styles.callout}>
      <b>{title}</b>
      {children}
    </div>
  );
}

/** Before a sign-in reset that leaves nobody who can approve. Shown to the Owner who asks and the one who decides. */
export function TooFewOwnersWarning({ name }: { name: string }) {
  return (
    <Callout title="Fewer than two Owners can sign in after this">
      <Help>
        Nobody can approve anything until {name} has set up sign-in again. If the link runs out first, the technical team has to
        give a new one. If you can, make someone else an Owner first.
      </Help>
    </Callout>
  );
}

/** The old value beside the new one. Used before and after every change. */
export function ChangePreview({ oldValue, newValue }: { oldValue: string; newValue: string }) {
  return (
    <div className={styles.change}>
      <span>Now: {oldValue}</span>
      <strong>New: {newValue}</strong>
    </div>
  );
}

/** After a decision: the value that counts, then the others. Each line is a label and a value. */
export function ChangeResult({ lines: [first, ...others] }: { lines: [label: string, value: string][] }) {
  return (
    <div className={styles.change}>
      {first && <strong>{first.join(': ')}</strong>}
      {others.map((line) => (
        <span key={line[0]}>{line.join(': ')}</span>
      ))}
    </div>
  );
}

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className={styles.facts}>
      {items.map(([label, value]) => (
        <div key={label} style={{ display: 'contents' }}>
          <dt className={styles.label}>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface PageHeaderProps {
  section: string;
  title: string;
  help?: string;
  back?: { to: string; label: string };
  action?: ReactNode;
}

export function PageHeader({ section, title, help, back, action }: PageHeaderProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();

  useEffect(() => {
    document.title = `${title} · Dominia staff dashboard`;
  }, [title]);

  // After moving to another page, keyboard and screen reader users start at its heading.
  useEffect(() => {
    if (key !== 'default') heading.current?.focus();
  }, [key]);

  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageTitle}>
        {back && <TextLink to={back.to}>{back.label}</TextLink>}
        <span className={styles.kicker}>{section}</span>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {help && <Help>{help}</Help>}
      </div>
      {action}
    </header>
  );
}
