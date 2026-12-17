import type { SerializedError } from '@reduxjs/toolkit';
import { type FetchBaseQueryError, skipToken } from '@reduxjs/toolkit/query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { formatCop } from '../../shared/formatCop';
import type { Product } from '../catalog/catalogApi';
import { Hoop } from '../catalog/Hoop';
import { BRAND_NAMES } from './card';
import type { useGetCheckoutSettingsQuery } from './checkoutApi';
import { orderPlaced, paymentApproved } from './checkoutSlice';
import { orderAmounts } from './orderAmounts';
import styles from './PaymentStep.module.css';
import {
  type Transaction,
  useCreateTransactionMutation,
  useGetTransactionQuery,
} from './transactionsApi';

/** The app checks the order every 2 s and gives up after 60 s: one hem stitch per check. */
const CHECK_EVERY_MS = 2000;
const CHECKS = 30;

type PaymentStepProps = {
  product: Product;
  quantity: number;
  settings: ReturnType<typeof useGetCheckoutSettingsQuery>;
  onBackToShop: () => void;
  onTryAnotherCard: () => void;
};

/** With `tryAgain`, the way forward is to try again; without it, back to the shop. */
type Failure = { message: string; tryAgain?: () => void };

type View = 'paying' | 'notPlaced' | 'approved' | 'declined' | 'error' | 'still';

/** The hidden heading that names each state and takes focus when it appears. */
const HEADING: Record<View, string> = {
  paying: 'Paying…',
  notPlaced: 'Order not placed',
  approved: 'Payment approved',
  declined: 'Card declined',
  error: 'Payment not processed',
  still: 'Still processing',
};

/** What the receipt tag says. */
const TAG: Record<View, string> = {
  paying: 'Paying…',
  notPlaced: 'Not placed',
  approved: 'Paid',
  declined: 'Not paid',
  error: 'Not paid',
  still: 'Still processing',
};

/** After Pay: places the order once for its key, checks it until it settles, and shows the result. */
export function PaymentStep({
  product,
  quantity,
  settings,
  onBackToShop,
  onTryAnotherCard,
}: PaymentStepProps) {
  const dispatch = useAppDispatch();
  const { intent, card, delivery, customerId, payment } = useAppSelector((state) => state.checkout);
  const transactionId = payment?.transactionId;
  const [createTransaction, { error, data: placed }] = useCreateTransactionMutation();
  const { data: checked, refetch } = useGetTransactionQuery(transactionId ?? skipToken);
  // The order's own reply until a status check answers, so its number shows even if every check fails.
  const transaction = checked ?? placed;
  const [checks, setChecks] = useState(0);
  const sentKey = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const provider = settings.data?.paymentsProvider;
  const status = transaction?.status;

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

  const pending = !!transactionId && (!status || status === 'PENDING');
  const checking = pending && checks < CHECKS;
  useEffect(() => {
    if (!checking) return;
    const timer = setInterval(() => {
      setChecks((done) => done + 1);
      void refetch();
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [checking, refetch]);

  // The card token isn't kept once paid.
  useEffect(() => {
    if (status === 'APPROVED' && card) dispatch(paymentApproved());
  }, [status, card, dispatch]);

  let failure: Failure | null = null;
  if (error) failure = whyNotPlaced(error, place);
  else if (settings.isError && !transactionId) {
    failure = {
      message: "We couldn't reach the payments provider. Try again.",
      tryAgain: () => void settings.refetch(),
    };
  }

  let view: View = 'paying';
  if (failure) view = 'notPlaced';
  else if (status === 'APPROVED') view = 'approved';
  else if (status === 'DECLINED' || status === 'VOIDED') view = 'declined';
  else if (status === 'ERROR') view = 'error';
  else if (pending && !checking) view = 'still';

  useEffect(() => headingRef.current?.focus(), [view]);

  const checkAgain = () => {
    setChecks(0);
    void refetch();
  };
  const backToShop = (
    <Button variant={view === 'approved' ? 'primary' : 'secondary'} onClick={onBackToShop}>
      Back to the shop
    </Button>
  );
  const amounts = amountsOf(
    transaction,
    settings.data && orderAmounts(product.priceInCents, quantity, settings.data),
  );
  const failed = view === 'declined' || view === 'error';

  let said: ReactNode;
  let buttons: ReactNode = null;
  if (view === 'paying') {
    said = (
      <>
        {card && (
          <p>
            Paying with {BRAND_NAMES[card.brand]} ending in {card.lastFour}.
          </p>
        )}
        <p className={styles.muted}>This takes a few seconds. Keep this page open.</p>
      </>
    );
  } else if (view === 'notPlaced') {
    said = <p role="alert">{failure!.message}</p>;
    buttons = failure!.tryAgain ? (
      <Button onClick={failure!.tryAgain}>Try again</Button>
    ) : (
      <Button onClick={onBackToShop}>Back to the shop</Button>
    );
  } else if (view === 'approved') {
    const { fullName, address, addressNotes, city, department } = delivery!;
    const to = [fullName, address, addressNotes, city, department].filter(Boolean).join(', ');
    said = (
      <p>
        <b>Payment approved.</b> We're preparing your order for {to}
        {/* An address ending in "D.C." already has its period. */}
        {to.endsWith('.') ? '' : '.'}
      </p>
    );
    buttons = backToShop;
  } else if (failed) {
    said = (
      <p>
        {view === 'declined' ? (
          <>
            <b>Card declined.</b> The card ending in {card?.lastFour} was declined.
          </>
        ) : (
          <>
            <b>Payment not processed.</b> We couldn't process this payment.
          </>
        )}{' '}
        Try another card, or come back to the shop.
      </p>
    );
    buttons = (
      <>
        <Button onClick={onTryAnotherCard}>Try another card</Button>
        {backToShop}
      </>
    );
  } else {
    said = (
      <p>
        <b>Still processing.</b> The payments provider hasn't confirmed this payment yet. Keep your
        order number in case you need to ask about it.
      </p>
    );
    buttons = (
      <>
        <Button onClick={checkAgain}>Check again</Button>
        {backToShop}
      </>
    );
  }

  return (
    <div className={styles.screen}>
      <div className={styles.column}>
        <div className={styles.body}>
          <Hoop size="status" slug={product.slug} />
          {/* Open while the order can still change: its edge is a running stitch until it settles. */}
          <div className={`${styles.tag} ${view === 'approved' || failed ? '' : styles.open}`}>
            <span className={styles.thread} aria-hidden="true" />
            {(view === 'approved' || failed) && <Mark ok={view === 'approved'} />}
            <p className={styles.state} aria-hidden="true">
              {TAG[view]}
            </p>
            {transaction && (
              <p className={styles.order}>
                Order <span className={styles.reference}>{transaction.reference}</span>
              </p>
            )}
            {failed ? (
              <p className={styles.untaken}>No money was taken.</p>
            ) : (
              amounts && (
                <dl className={styles.amounts}>
                  <div>
                    <dt>
                      {product.name}, {quantity} {quantity === 1 ? 'unit' : 'units'}
                    </dt>
                    <dd>{formatCop(amounts.product)}</dd>
                  </div>
                  <div>
                    <dt>Fees</dt>
                    <dd>{formatCop(amounts.fees)}</dd>
                  </div>
                  <div className={styles.total}>
                    <dt>Total</dt>
                    <dd>{formatCop(amounts.total)}</dd>
                  </div>
                </dl>
              )
            )}
            {(view === 'paying' || view === 'still') && transactionId && (
              <Hem done={view === 'still' ? CHECKS : checks} />
            )}
          </div>
          <h2 className="visually-hidden" ref={headingRef} tabIndex={-1}>
            {HEADING[view]}
          </h2>
          <div className={styles.said} role="status">
            {said}
          </div>
        </div>
        {buttons && <div className={styles.foot}>{buttons}</div>}
      </div>
    </div>
  );
}

/** The result stitched in the tag's corner: drawn once, already drawn with reduced motion. */
function Mark({ ok }: { ok: boolean }) {
  return (
    <svg
      className={`${styles.mark} ${ok ? styles.ok : styles.no}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {ok ? (
        <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
      ) : (
        <>
          <path pathLength={1} d="M6.5 6.5l11 11" />
          <path pathLength={1} d="M17.5 6.5l-11 11" />
        </>
      )}
    </svg>
  );
}

/** One stitch per status check along the tag's hem; a full row is 60 seconds. */
function Hem({ done }: { done: number }) {
  return (
    <svg className={styles.hem} viewBox="0 0 246 12" aria-hidden="true">
      {Array.from({ length: CHECKS }, (_, i) =>
        i < done ? (
          <line key={i} className={styles.stitch} x1={2 + i * 8.2} y1={6} x2={7 + i * 8.2} y2={6} />
        ) : (
          <circle key={i} className={styles.hole} cx={4.5 + i * 8.2} cy={6} r={1.8} />
        ),
      )}
    </svg>
  );
}

/** Amounts in cents: the order's own once it's known, otherwise the summary's. */
function amountsOf(transaction?: Transaction, summary?: ReturnType<typeof orderAmounts>) {
  if (transaction) {
    const { productInCents, baseFeeInCents, deliveryFeeInCents, totalInCents } =
      transaction.amounts;
    return {
      product: productInCents,
      fees: baseFeeInCents + deliveryFeeInCents,
      total: totalInCents,
    };
  }
  return (
    summary && {
      product: summary.product,
      fees: summary.baseFee + summary.deliveryFee,
      total: summary.total,
    }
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
