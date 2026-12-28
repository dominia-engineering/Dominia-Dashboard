import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Label } from './Layout';
import styles from './forms.module.css';

interface FieldProps {
  label: string;
  error?: string | undefined;
  help?: ReactNode;
}

function useFieldIds({ error, help }: Pick<FieldProps, 'error' | 'help'>) {
  const id = useId();
  const describedBy = [help ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return { id, describedBy: describedBy || undefined };
}

function FieldFrame({ id, label, error, help, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        <Label>{label}</Label>
      </label>
      {children}
      {help && <FieldHelp id={`${id}-help`}>{help}</FieldHelp>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

function FieldHelp({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span id={id} className={styles.fieldHelp}>
      {children}
    </span>
  );
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span id={id} className={styles.error}>
      {children}
    </span>
  );
}

export function TextField({ label, error, help, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const { id, describedBy } = useFieldIds({ error, help });
  return (
    <FieldFrame id={id} label={label} error={error} help={help}>
      <input {...rest} id={id} className={styles.input} aria-invalid={Boolean(error)} aria-describedby={describedBy} />
    </FieldFrame>
  );
}

export function TextArea({ label, error, help, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, describedBy } = useFieldIds({ error, help });
  return (
    <FieldFrame id={id} label={label} error={error} help={help}>
      <textarea rows={3} {...rest} id={id} className={styles.input} aria-invalid={Boolean(error)} aria-describedby={describedBy} />
    </FieldFrame>
  );
}

interface SelectFieldProps {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}

export function SelectField({ label, options, value, onChange }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label}>
      <select id={id} className={styles.input} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </FieldFrame>
  );
}

const CODE_LENGTH = 6;

/** The 6-digit code. Pass `label` with where the code comes from. */
export function CodeField({ label, error, help, value, onChange }: FieldProps & { value: string; onChange: (value: string) => void }) {
  const { id, describedBy } = useFieldIds({ error, help });
  return (
    <FieldFrame id={id} label={label} error={error} help={help}>
      <div className={styles.code}>
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        <div className={styles.boxes} aria-hidden="true">
          {Array.from({ length: CODE_LENGTH }, (_, index) => {
            const isNext = index === Math.min(value.length, CODE_LENGTH - 1);
            return (
              <span key={index} className={isNext ? `${styles.box} ${styles.boxNext}` : styles.box}>
                {value[index]}
              </span>
            );
          })}
        </div>
      </div>
    </FieldFrame>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | undefined;
}

export function ChoiceField<T extends string>({ label, options, value, onChange, error }: ChoiceProps<T>) {
  const { id, describedBy } = useFieldIds({ error, help: undefined });
  return (
    <fieldset className={styles.choices} aria-describedby={describedBy} data-invalid={error ? true : undefined}>
      <legend>
        <Label>{label}</Label>
      </legend>
      {options.map((option) => (
        <label key={option}>
          <input type="radio" name={id} checked={option === value} onChange={() => onChange(option)} />
          <span>{option}</span>
        </label>
      ))}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}

interface TickProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | undefined;
}

export function TickField({ label, checked, onChange, error }: TickProps) {
  const { id, describedBy } = useFieldIds({ error, help: undefined });
  return (
    <div className={styles.message}>
      <label className={styles.tick} htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        <span>{label}</span>
      </label>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** A problem with the whole form, read out as soon as it appears. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className={`${styles.message} ${styles.error}`}>
      {children}
    </div>
  );
}

/** After a failed check, moves to the first field with an error. Call it once the errors are on screen. */
export function focusFirstError(form: HTMLFormElement | null): void {
  form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] input')?.focus();
}
