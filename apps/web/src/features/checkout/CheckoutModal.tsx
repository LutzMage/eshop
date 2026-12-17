import { type SyntheticEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { api } from '../../app/api';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { formatCop } from '../../shared/formatCop';
import { useGetProductsQuery } from '../catalog/catalogApi';
import { CardStep } from './CardStep';
import { useGetCheckoutSettingsQuery } from './checkoutApi';
import styles from './CheckoutModal.module.css';
import { anotherCardChosen, backToCard, closed } from './checkoutSlice';
import { DeliveryStep } from './DeliveryStep';
import { PaymentStep } from './PaymentStep';
import { Step } from './Step';
import { SummaryBackdrop } from './SummaryBackdrop';

/** The featured product's Pay button, where focus returns when the checkout closes. */
export const PAY_BUTTON_ID = 'pay-with-card';
/** The featured product's heading, where "Back to the shop" puts focus: its Pay button may be gone. */
export const PRODUCT_HEADING_ID = 'featured-product';

const Stitch = () => (
  <svg className={styles.stitch} viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

/** The checkout, in a native modal dialog over the product page: the two steps, then the summary. */
export function CheckoutModal() {
  const dispatch = useAppDispatch();
  const { step, intent } = useAppSelector((state) => state.checkout);
  const { data: products, isFetching: refreshingStock } = useGetProductsQuery();
  const product = intent && products?.find((p) => p.id === intent.productId);
  const inCheckout = step !== 'product';
  const open = inCheckout && !!product;
  const onSheet = open && (step === 'card' || step === 'delivery');
  const settings = useGetCheckoutSettingsQuery(undefined, { skip: !open });
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Before the steps' effects run, so a step heading can take focus inside the open dialog.
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Restored progress can't go on for a product that is gone or no longer has that many in stock.
  // Once paying, the order's own reserved units have lowered the stock, so only a gone product counts;
  // and stock being fetched again (after "Try another card") isn't judged until it arrives.
  const paying = step === 'payment';
  useEffect(() => {
    if (!inCheckout || !products || refreshingStock) return;
    if (!product || (!paying && product.stock < intent!.quantity)) dispatch(closed());
  }, [inCheckout, paying, products, refreshingStock, product, intent, dispatch]);

  // Closed now, not on the dialog's `close` event, which a browser may deliver late.
  const closeCheckout = () => {
    flushSync(() => dispatch(closed()));
    document.getElementById(PAY_BUTTON_ID)?.focus();
  };
  const backToShop = () => {
    flushSync(() => dispatch(closed()));
    dispatch(api.util.invalidateTags(['Products']));
    document.getElementById(PRODUCT_HEADING_ID)?.focus();
  };
  // A failed payment's units are released, and the next charge needs fresh acceptance tokens.
  const tryAnotherCard = () => {
    dispatch(api.util.invalidateTags(['Products', 'CheckoutSettings']));
    dispatch(anotherCardChosen());
  };
  // A payment in progress can't be abandoned with Esc.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (paying) event.preventDefault();
    else closeCheckout();
  };
  // The browser closed the dialog by itself while a step was showing. Some browsers do so on a
  // second Esc even when the first was refused, so a payment in progress opens it again.
  const onClose = () => {
    if (!open) return;
    if (paying) dialogRef.current!.showModal();
    else closeCheckout();
  };

  let content = null;
  if (onSheet) {
    const [number, title] =
      step === 'card' ? ([1, 'Card details'] as const) : ([2, 'Delivery details'] as const);
    if (settings.isError) {
      content = (
        <Step number={number} title={title}>
          <div className={styles.status} role="alert">
            <p>We couldn't reach the payments provider. Try again.</p>
            <Button variant="secondary" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </div>
        </Step>
      );
    } else if (!settings.data) {
      content = (
        <Step number={number} title={title} busy>
          <p className={styles.status}>Getting the checkout ready…</p>
        </Step>
      );
    } else if (step === 'card') {
      content = <CardStep provider={settings.data.paymentsProvider} />;
    } else {
      content = <DeliveryStep />;
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Checkout"
      onCancel={onCancel}
      onClose={onClose}
    >
      {open && step === 'summary' && (
        <SummaryBackdrop
          product={product}
          quantity={intent!.quantity}
          settings={settings}
          onClose={closeCheckout}
        />
      )}
      {open && paying && (
        <PaymentStep
          product={product}
          quantity={intent!.quantity}
          settings={settings}
          onBackToShop={backToShop}
          onTryAnotherCard={tryAnotherCard}
        />
      )}
      {onSheet && (
        <div className={styles.sheet}>
          <nav className={styles.labels} aria-label="Checkout steps">
            {step === 'card' ? (
              <span className={styles.current} aria-current="step">
                <Stitch />1 Card
                <Stitch />
              </span>
            ) : (
              <button type="button" className={styles.done} onClick={() => dispatch(backToCard())}>
                <Stitch />1 Card<span className="visually-hidden">: back to card details</span>
                <Stitch />
              </button>
            )}
            <span
              className={step === 'delivery' ? styles.current : styles.todo}
              aria-current={step === 'delivery' ? 'step' : undefined}
            >
              <Stitch />2 Delivery
              <Stitch />
            </span>
          </nav>
          <button
            type="button"
            className={styles.close}
            aria-label="Close checkout"
            onClick={closeCheckout}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
          </button>
          <p className={styles.hem}>
            <span className={styles.name}>{product.name}</span>
            <span className={styles.quantity}>
              {intent!.quantity} {intent!.quantity === 1 ? 'unit' : 'units'}
            </span>
            <span className={styles.amount}>
              {formatCop(product.priceInCents * intent!.quantity)}
            </span>
          </p>
          {content}
        </div>
      )}
    </dialog>
  );
}
