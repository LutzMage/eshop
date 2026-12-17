import { type FormEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { BrandLogo } from './BrandLogo';
import {
  BRAND_NAMES,
  type CardFields,
  detectBrand,
  formatCardNumber,
  formatExpiry,
  validateCard,
} from './card';
import styles from './CardStep.module.css';
import type { CheckoutSettings } from './checkoutApi';
import { cardCleared, cardSaved } from './checkoutSlice';
import { Step } from './Step';
import { FieldPair, TextField } from './TextField';
import { tokenizeCard } from './tokenizeCard';
import { useFieldChecks } from './useFieldChecks';

const EMPTY: CardFields = { number: '', expiry: '', cvc: '', holder: '' };
const FORMAT = {
  number: formatCardNumber,
  expiry: formatExpiry,
  cvc: (value: string) => value.replace(/\D/g, '').slice(0, 3),
};
const FAILURES = {
  rejected: "The payments provider couldn't verify this card. Check the number and expiry.",
  unsupported: 'We accept VISA and Mastercard.',
  unreachable: "We couldn't reach the payments provider. Try again.",
};
const validate = (fields: CardFields) => validateCard(fields, new Date());

type CardStepProps = { provider: CheckoutSettings['paymentsProvider'] };

/** The card form. Its fields live only here: just the provider's token reaches the store. */
export function CardStep({ provider }: CardStepProps) {
  const dispatch = useAppDispatch();
  const saved = useAppSelector((state) => state.checkout.card);
  const { fields, field, checkAll } = useFieldChecks(EMPTY, validate, FORMAT);
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const numberRef = useRef<HTMLInputElement>(null);

  if (saved) {
    const swapCard = () => {
      flushSync(() => dispatch(cardCleared()));
      numberRef.current?.focus();
    };
    return (
      <Step
        number={1}
        title="Card details"
        onSubmit={(event) => {
          event.preventDefault();
          dispatch(cardSaved(saved));
        }}
        footer={<Button type="submit">Continue to delivery</Button>}
      >
        <div className={styles.saved}>
          <p className={styles.savedCard}>
            <BrandLogo brand={saved.brand} decorative />
            {BRAND_NAMES[saved.brand]} ending in {saved.lastFour}
          </p>
          <p className={styles.note}>
            Checked by the payments provider. Only the last four digits are kept.
          </p>
        </div>
        <Button className={styles.swap} variant="secondary" onClick={swapCard}>
          Use a different card
        </Button>
      </Step>
    );
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    setFailure(undefined);
    if (!checkAll(event.currentTarget)) return;

    sending.current = true;
    setBusy(true);
    const result = await tokenizeCard(provider, fields);
    sending.current = false;
    setBusy(false);
    if (result.ok) dispatch(cardSaved(result.card));
    else setFailure(FAILURES[result.reason]);
  };

  const brand = detectBrand(fields.number);
  return (
    <Step
      number={1}
      title="Card details"
      onSubmit={submit}
      busy={busy}
      failure={failure}
      footer={
        <Button type="submit">{busy ? 'Checking your card…' : 'Continue to delivery'}</Button>
      }
    >
      <TextField
        label="Card number"
        inputMode="numeric"
        autoComplete="cc-number"
        adornment={brand && <BrandLogo brand={brand} className={styles.brand} />}
        ref={numberRef}
        {...field('number')}
      />
      <FieldPair>
        <TextField
          label="Expiry"
          placeholder="MM/YY"
          inputMode="numeric"
          autoComplete="cc-exp"
          {...field('expiry')}
        />
        <TextField label="CVC" inputMode="numeric" autoComplete="cc-csc" {...field('cvc')} />
      </FieldPair>
      <TextField
        label="Name on card"
        autoComplete="cc-name"
        autoCapitalize="words"
        spellCheck={false}
        {...field('holder')}
      />
    </Step>
  );
}
