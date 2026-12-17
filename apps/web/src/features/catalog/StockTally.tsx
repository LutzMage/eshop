import type { CSSProperties } from 'react';
import { stockLabel } from './stockLabel';
import styles from './StockTally.module.css';

const CELLS = 10;

/** Stock as cross stitches: one X per unit, up to 10, then the exact count as text. */
export function StockTally({ stock }: { stock: number }) {
  return (
    <p className={styles.tally}>
      <svg viewBox="0 0 160 14" width="192" height="17" aria-hidden="true">
        {Array.from({ length: CELLS }, (_, i) =>
          i < stock ? (
            <path
              key={i}
              className={styles.stitch}
              style={{ '--i': i } as CSSProperties}
              pathLength={1}
              transform={`translate(${i * 16} 0)`}
              d="M1 1l12 12M13 1L1 13"
            />
          ) : (
            <circle key={i} className={styles.hole} cx={i * 16 + 7} cy={7} r={2.5} />
          ),
        )}
      </svg>
      <span>{stockLabel(stock)}</span>
    </p>
  );
}
