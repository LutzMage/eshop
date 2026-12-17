import type { SerializedError } from '@reduxjs/toolkit';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { BRAND_NAMES } from './card';
import type { useGetCheckoutSettingsQuery } from './checkoutApi';
import { orderPlaced } from './checkoutSlice';
import styles from './PaymentStep.module.css';
import { useCreateTransactionMutation } from './transactionsApi';

type PaymentStepProps = {
  settings: ReturnType<typeof useGetCheckoutSettingsQuery>;
  onBackToShop: () => void;
};

/** With `tryAgain`, the way forward is to try again; without it, back to the shop. */
type Failure = { message: string; tryAgain?: () => void };

/** After Pay: places the order once for its key, then waits for the result. */
export function PaymentStep({ settings, onBackToShop }: PaymentStepProps) {
  const dispatch = useAppDispatch();
  const { intent, card, delivery, customerId, payment } = useAppSelector((state) => state.checkout);
  const [createTransaction, { error }] = useCreateTransactionMutation();
  const sentKey = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const provider = settings.data?.paymentsProvider;

  useEffect(() => headingRef.current?.focus(), []);

  const place = () => {
    // The payment step always has these until the order is placed (see progress.ts).
    if (!provider || !intent || !card || !delivery || !customerId || !payment) return;
    const { address, addressNotes, city, department } = delivery;
    void createTransaction({
      idempotencyKey: payment.idempotencyKey,
      productId: intent.productId,
      quantity: intent.quantity,
      customerId,
      cardToken: card.token,
      acceptanceToken: provider.acceptance.token,
      personalDataToken: provider.personalData.token,
      shippingAddress: { address, addressNotes, city, department },
    }).then((result) => {
      if (result.data) dispatch(orderPlaced({ transactionId: result.data.id }));
    });
  };

  // Once per key: React may run effects twice, and two requests at once could place two orders.
  useEffect(() => {
    if (!payment || payment.transactionId || !provider) return;
    if (sentKey.current === payment.idempotencyKey) return;
    sentKey.current = payment.idempotencyKey;
    place();
  });

  let failure: Failure | null = null;
  if (error) failure = whyNotPlaced(error, place);
  else if (settings.isError && !payment?.transactionId) {
    failure = {
      message: "We couldn't reach the payments provider. Try again.",
      tryAgain: () => void settings.refetch(),
    };
  }

  return (
    <div className={styles.screen}>
      <div className={styles.column}>
        <div className={styles.body} role="status">
          <h2 className={styles.title} ref={headingRef} tabIndex={-1}>
            {failure ? 'Order not placed' : 'Paying…'}
          </h2>
          {failure ? (
            <p role="alert">{failure.message}</p>
          ) : (
            <>
              {card && (
                <p>
                  Paying with {BRAND_NAMES[card.brand]} ending in {card.lastFour}.
                </p>
              )}
              <p className={styles.muted}>This takes a few seconds. Keep this page open.</p>
            </>
          )}
        </div>
        {failure && (
          <div className={styles.foot}>
            {failure.tryAgain ? (
              <Button onClick={failure.tryAgain}>Try again</Button>
            ) : (
              <Button onClick={onBackToShop}>Back to the shop</Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Why our API didn't place the order. */
function whyNotPlaced(
  error: FetchBaseQueryError | SerializedError,
  sendAgain: () => void,
): Failure {
  const status =
    'status' in error
      ? error.status === 'PARSING_ERROR'
        ? error.originalStatus
        : error.status
      : undefined;
  if (status === 409) {
    return { message: "There aren't enough units of this product left." };
  }
  // Sending the same key again is safe: the API returns the order instead of charging twice.
  if (
    status === 'FETCH_ERROR' ||
    status === 'TIMEOUT_ERROR' ||
    (typeof status === 'number' && status >= 500)
  ) {
    return { message: "We couldn't place your order. Try again.", tryAgain: sendAgain };
  }
  return { message: "We couldn't place your order." };
}
