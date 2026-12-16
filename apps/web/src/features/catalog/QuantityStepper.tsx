import styles from './QuantityStepper.module.css';

type QuantityStepperProps = { value: number; onDecrement: () => void; onIncrement: () => void };

/** The bounds live in the reducer, so both buttons always work and never step past them. */
export function QuantityStepper({ value, onDecrement, onIncrement }: QuantityStepperProps) {
  return (
    <div className={styles.stepper} role="group" aria-label="Quantity">
      <button type="button" className={styles.step} aria-label="Remove one" onClick={onDecrement}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10" />
        </svg>
      </button>
      <output className={styles.value} aria-live="polite">
        {value}
      </output>
      <button type="button" className={styles.step} aria-label="Add one" onClick={onIncrement}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h10M8 3v10" />
        </svg>
      </button>
    </div>
  );
}
