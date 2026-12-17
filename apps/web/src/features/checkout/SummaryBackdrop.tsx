import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { formatCop } from '../../shared/formatCop';
import type { Product } from '../catalog/catalogApi';
import { Hoop } from '../catalog/Hoop';
import { BrandLogo } from './BrandLogo';
import { BRAND_NAMES } from './card';
import type { useGetCheckoutSettingsQuery } from './checkoutApi';
import { backToDelivery, paymentStarted } from './checkoutSlice';
import { newIdempotencyKey } from './idempotencyKey';
import { orderAmounts } from './orderAmounts';
import styles from './SummaryBackdrop.module.css';

type SummaryBackdropProps = {
  product: Product;
  quantity: number;
  settings: ReturnType<typeof useGetCheckoutSettingsQuery>;
  onClose: () => void;
};

type Document = 'policy' | 'personalData';

/** The last screen before paying: the product in its hoop, the amounts on a tag hanging from it. */
export function SummaryBackdrop({ product, quantity, settings, onClose }: SummaryBackdropProps) {
  const dispatch = useAppDispatch();
  // The summary step always has both: the slice only gets here after saving them.
  const card = useAppSelector((state) => state.checkout.card)!;
  const delivery = useAppSelector((state) => state.checkout.delivery)!;
  // Consent belongs to the moment of paying, so it is never saved.
  const [accepted, setAccepted] = useState<Record<Document, boolean>>({
    policy: false,
    personalData: false,
  });
  const [tried, setTried] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const requested = useRef(false);
  const messageId = useId();

  // Without preventScroll, focusing while the front layer still slides up scrolls the screen to
  // the bottom, hiding the hoop and the tag.
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);

  const provider = settings.data?.paymentsProvider;
  const missing = tried && !(accepted.policy && accepted.personalData);

  const pay = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    flushSync(() => setTried(true));
    // The boxes sit below the fold on small phones: focusing one scrolls it into view.
    const unticked = event.currentTarget.querySelector<HTMLInputElement>(
      'input[type="checkbox"]:not(:checked)',
    );
    if (unticked) unticked.focus();
    // One payment request per summary: a double press must never become two charges.
    else if (provider && !requested.current) {
      // The payment step sends the order with this key and the documents' tokens.
      const idempotencyKey = newIdempotencyKey();
      requested.current = true;
      dispatch(paymentStarted({ idempotencyKey }));
    }
  };

  const consent = (name: Document, label: string, link: string, url: string) => (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={accepted[name]}
        onChange={(event) => setAccepted({ ...accepted, [name]: event.target.checked })}
        aria-invalid={tried && !accepted[name] ? true : undefined}
        aria-describedby={missing ? messageId : undefined}
      />
      <span className={styles.box} aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </span>
      <span>
        {label}{' '}
        <a href={url} target="_blank" rel="noopener noreferrer">
          {link}
        </a>
      </span>
    </label>
  );

  let content;
  if (settings.isError) {
    content = (
      <div className={styles.status} role="alert">
        <p>We couldn't reach the payments provider. Try again.</p>
        <Button variant="secondary" onClick={() => settings.refetch()}>
          Try again
        </Button>
      </div>
    );
  } else if (!settings.data || !provider) {
    content = <p className={styles.status}>Getting the checkout ready…</p>;
  } else {
    const amounts = orderAmounts(product.priceInCents, quantity, settings.data);
    const address = [
      delivery.fullName,
      delivery.address,
      delivery.addressNotes,
      delivery.city,
      delivery.department,
    ]
      .filter(Boolean)
      .join(', ');
    content = (
      <>
        <div className={styles.tag}>
          <span className={styles.thread} aria-hidden="true" />
          <dl className={styles.amounts}>
            <div>
              <dt>
                {product.name}, {quantity} {quantity === 1 ? 'unit' : 'units'}
              </dt>
              <dd>{formatCop(amounts.product)}</dd>
            </div>
            <div>
              <dt>Base fee</dt>
              <dd>{formatCop(amounts.baseFee)}</dd>
            </div>
            <div>
              <dt>Delivery fee</dt>
              <dd>{formatCop(amounts.deliveryFee)}</dd>
            </div>
            <div className={styles.total}>
              <dt>Total</dt>
              <dd>{formatCop(amounts.total)}</dd>
            </div>
          </dl>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>Paying with</dt>
            <dd>
              <BrandLogo brand={card.brand} decorative />
              {BRAND_NAMES[card.brand]} ending in {card.lastFour}
            </dd>
          </div>
          <div>
            <dt>Delivering to</dt>
            <dd>{address}</dd>
          </div>
        </dl>
        <div className={styles.consent}>
          {consent('policy', 'I accept the', 'end-user policy', provider.acceptance.url)}
          {consent(
            'personalData',
            'I authorize the use of my',
            'personal data',
            provider.personalData.url,
          )}
          {missing && (
            <p className={styles.message} id={messageId}>
              Accept both documents to pay.
            </p>
          )}
        </div>
        <div className={styles.paybar}>
          <Button type="submit">Pay {formatCop(amounts.total)}</Button>
        </div>
      </>
    );
  }

  return (
    <div className={styles.backdrop}>
      <div className={styles.column}>
        <div className={styles.bar}>
          <button type="button" className={styles.back} onClick={() => dispatch(backToDelivery())}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14.5 5.5L8 12l6.5 6.5" />
            </svg>
            Back to delivery
          </button>
          <button
            type="button"
            className={styles.close}
            aria-label="Close checkout"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
          </button>
        </div>
        <Hoop size="summary" slug={product.slug} />
        <form className={styles.front} onSubmit={pay} noValidate>
          <h2 className="visually-hidden" ref={headingRef} tabIndex={-1}>
            Order summary
          </h2>
          {content}
        </form>
      </div>
    </div>
  );
}
