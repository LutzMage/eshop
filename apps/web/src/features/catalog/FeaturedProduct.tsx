import type { Ref } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { formatCop } from '../../shared/formatCop';
import { PAY_BUTTON_ID, PRODUCT_HEADING_ID } from '../checkout/CheckoutModal';
import { started } from '../checkout/checkoutSlice';
import type { Product } from './catalogApi';
import { quantityDecremented, quantityIncremented, selectQuantity } from './catalogSlice';
import styles from './FeaturedProduct.module.css';
import { Hoop } from './Hoop';
import { QuantityStepper } from './QuantityStepper';
import { StockTally } from './StockTally';

type FeaturedProductProps = { product: Product; headingRef: Ref<HTMLHeadingElement> };

export function FeaturedProduct({ product, headingRef }: FeaturedProductProps) {
  const dispatch = useAppDispatch();
  const quantity = useAppSelector((state) => selectQuantity(state.catalog, product));
  const inStock = product.stock > 0;

  return (
    <article className={styles.featured}>
      <Hoop size="featured" slug={product.slug} alt={product.name} />
      <h2 className={styles.name} id={PRODUCT_HEADING_ID} ref={headingRef} tabIndex={-1}>
        {product.name}
      </h2>
      {/* shortcut: the shop writes every description in Spanish; add a language field to Product if that changes */}
      <p className={styles.description} lang="es">
        {product.description}
      </p>
      {/* A new key restarts the stitch-in animation when another product is featured. */}
      <StockTally key={product.id} stock={product.stock} />
      <div className={styles.buy}>
        <p className={styles.price}>{formatCop(product.priceInCents)}</p>
        {inStock && (
          <QuantityStepper
            value={quantity}
            onDecrement={() => dispatch(quantityDecremented(product))}
            onIncrement={() => dispatch(quantityIncremented(product))}
          />
        )}
      </div>
      {inStock && (
        <Button
          id={PAY_BUTTON_ID}
          onClick={() => dispatch(started({ productId: product.id, quantity }))}
        >
          Pay with credit card
        </Button>
      )}
    </article>
  );
}
