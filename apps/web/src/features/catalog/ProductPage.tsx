import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { useGetProductsQuery } from './catalogApi';
import { productSelected, selectFeaturedProduct } from './catalogSlice';
import { FeaturedProduct } from './FeaturedProduct';
import { Hoop } from './Hoop';
import { ProductList } from './ProductList';
import styles from './ProductPage.module.css';

export function ProductPage() {
  const dispatch = useAppDispatch();
  const { data: products, isError, refetch } = useGetProductsQuery();
  const selectedProductId = useAppSelector((state) => state.catalog.selectedProductId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const featured = products && selectFeaturedProduct(products, selectedProductId);

  const select = (productId: string) => {
    // Render the new product first, so focus lands on its name, not the old one.
    flushSync(() => dispatch(productSelected(productId)));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    headingRef.current?.focus({ preventScroll: true });
  };

  let content;
  if (products && featured) {
    content = (
      <>
        <FeaturedProduct product={featured} headingRef={headingRef} />
        <ProductList products={products.filter((p) => p !== featured)} onSelect={select} />
      </>
    );
  } else if (products) {
    content = (
      <p className={styles.status}>The workshop is empty right now. New pieces are on the loom.</p>
    );
  } else if (isError) {
    content = (
      <div className={styles.status} role="alert">
        <svg className={styles.failed} viewBox="0 0 48 48" aria-hidden="true">
          <path d="M12 12l24 24M36 12L12 36" />
        </svg>
        <p>We couldn't load the shop. Check your connection and try again.</p>
        <Button variant="secondary" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  } else {
    content = (
      <div className={styles.status}>
        <Hoop size="featured" />
        <p>Loading the workshop…</p>
      </div>
    );
  }

  return (
    <main className={styles.page} aria-busy={!products && !isError}>
      {content}
    </main>
  );
}
