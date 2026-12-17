import { useId } from 'react';
import { formatCop } from '../../shared/formatCop';
import type { Product } from './catalogApi';
import { Hoop } from './Hoop';
import styles from './ProductList.module.css';
import { stockLabel } from './stockLabel';

type ProductListProps = { products: readonly Product[]; onSelect: (productId: string) => void };

export function ProductList({ products, onSelect }: ProductListProps) {
  const headingId = useId();
  if (products.length === 0) return null;

  return (
    <section className={styles.more} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        More from the workshop
      </h2>
      <ul className={styles.list}>
        {products.map((product) => (
          <li key={product.id}>
            {/* The whole row is one button. */}
            <button type="button" className={styles.row} onClick={() => onSelect(product.id)}>
              <Hoop size="row" slug={product.slug} />
              <span className={styles.text}>
                <span className={styles.name}>{product.name}</span>
                <span className={styles.meta}>
                  <span>{formatCop(product.priceInCents)}</span>
                  <span>{stockLabel(product.stock)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
