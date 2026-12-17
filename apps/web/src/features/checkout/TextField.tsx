import { type ComponentProps, type ReactNode, useId } from 'react';
import styles from './TextField.module.css';

type TextFieldProps = ComponentProps<'input'> & {
  label: ReactNode;
  /** Shown under the field and tied to it; marks the field invalid. */
  error?: string;
  /** Shown inside the field, at its right end (the card brand). */
  adornment?: ReactNode;
};

export function TextField({ label, error, adornment, className, ...input }: TextFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.box} data-invalid={error ? '' : undefined}>
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? messageId : undefined}
          {...input}
        />
        {adornment}
      </div>
      {error && (
        <p className={styles.message} id={messageId}>
          {error}
        </p>
      )}
    </div>
  );
}
