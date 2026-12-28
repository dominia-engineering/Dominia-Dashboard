import type { ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import styles from './ui.module.css';

interface Look {
  /** The one main action of a screen. */
  main?: boolean;
  /** The chosen one of a row of buttons. */
  strong?: boolean;
  wide?: boolean;
  small?: boolean;
}

function classFor({ main, strong, wide, small }: Look): string {
  return [styles.button, main && styles.buttonMain, strong && styles.buttonStrong, wide && styles.buttonWide, small && styles.buttonSmall]
    .filter(Boolean)
    .join(' ');
}

/** While a form is sending, pass aria-disabled, not disabled: a disabled button loses keyboard focus. */
export function Button({ main, strong, wide, small, type = 'button', ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} type={type} className={classFor({ main, strong, wide, small })} />;
}

export function ButtonLink({ main, strong, wide, small, ...rest }: Look & LinkProps) {
  return <Link {...rest} className={classFor({ main, strong, wide, small })} />;
}

export function TextButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} type="button" className={styles.textLink} />;
}

export function TextLink(props: LinkProps) {
  return <Link {...props} className={styles.textLink} />;
}
