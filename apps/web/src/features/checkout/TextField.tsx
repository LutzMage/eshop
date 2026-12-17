import { type ComponentProps, type ReactNode, useId } from 'react';
import styles from './TextField.module.css';

type Control = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string };

type FieldProps = {
  label: ReactNode;
  /** Shown under the field and tied to it; marks the field invalid. */
  error?: string;
  className?: string;
  children: (control: Control) => ReactNode;
};

/** The label, the box and the message every checkout field shares. */
function Field({ label, error, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.box} data-invalid={error ? '' : undefined}>
        {children({
          id,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? messageId : undefined,
        })}
      </div>
      {error && (
        <p className={styles.message} id={messageId}>
          {error}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = ComponentProps<'input'> & {
  label: ReactNode;
  error?: string;
  /** Shown inside the field, at its right end (the card brand). */
  adornment?: ReactNode;
};

export function TextField({ label, error, adornment, className, ...input }: TextFieldProps) {
  return (
    <Field label={label} error={error} className={className}>
      {(control) => (
        <>
          <input {...control} {...input} />
          {adornment}
        </>
      )}
    </Field>
  );
}

type SelectFieldProps = ComponentProps<'select'> & {
  label: ReactNode;
  error?: string;
  /** Shown until something is chosen; it isn't one of the options. */
  placeholder: string;
  options: readonly string[];
};

export function SelectField({
  label,
  error,
  className,
  placeholder,
  options,
  ...select
}: SelectFieldProps) {
  return (
    <Field label={label} error={error} className={className}>
      {(control) => (
        <>
          <select {...control} {...select}>
            <option value="" disabled hidden>
              {placeholder}
            </option>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9.5l6 6 6-6" />
          </svg>
        </>
      )}
    </Field>
  );
}

/** Two short fields on one row; each keeps its message under it. */
export function FieldPair({ children }: { children: ReactNode }) {
  return <div className={styles.pair}>{children}</div>;
}
