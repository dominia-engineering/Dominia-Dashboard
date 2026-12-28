import { useEffect, useRef, type ReactNode } from 'react';
import ui from '../../shared/ui/ui.module.css';
import styles from './auth.module.css';

/** The title last shown, so a new step can be told apart from the first screen of a visit. */
let lastTitle: string | null = null;

/** The logo, tagline and panel around every sign-in and joining screen. */
export function SignInFrame({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${title} · Dominia staff dashboard`;
    // On a new step, start at its heading. On the first one, leave focus where the browser put it.
    if (lastTitle !== null && title !== lastTitle) heading.current?.focus();
    lastTitle = title;
  }, [title]);

  return (
    <main className={styles.page}>
      <div className={styles.column}>
        <span className={styles.logo}>
          DOMINIA<i>.</i>
        </span>
        <span className={styles.tagline}>Staff dashboard</span>
        <div className={`${ui.panel} ${ui.stack}`}>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
        </div>
      </div>
    </main>
  );
}
