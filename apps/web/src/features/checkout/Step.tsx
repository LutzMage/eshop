import { type FormEventHandler, type ReactNode, useEffect, useRef } from 'react';
import styles from './Step.module.css';

type StepProps = {
  number: 1 | 2;
  title: string;
  children?: ReactNode;
  /** The pinned footer: the step's one primary button. */
  footer?: ReactNode;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  busy?: boolean;
  /** Why the last Continue failed, announced as an alert under the fields. */
  failure?: string;
};

/** One step of the checkout sheet: its heading and fields scroll, its button stays pinned. */
export function Step({ number, title, children, footer, onSubmit, busy, failure }: StepProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Each step announces itself when it appears.
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <form className={styles.step} onSubmit={onSubmit} aria-busy={busy} noValidate>
      <div className={styles.body}>
        <h2 className={styles.heading} ref={headingRef} tabIndex={-1}>
          {title}
          <span className="visually-hidden">, step {number} of 2</span>
        </h2>
        {children}
        {failure && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
      </div>
      {footer && <div className={styles.foot}>{footer}</div>}
    </form>
  );
}
