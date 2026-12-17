import { type ChangeEvent, type FormEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { Button } from '../../shared/Button';
import { BrandLogo } from './BrandLogo';
import {
  BRAND_NAMES,
  type CardErrors,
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
import { TextField } from './TextField';
import { tokenizeCard } from './tokenizeCard';

type Field = keyof CardFields;

const EMPTY: CardFields = { number: '', expiry: '', cvc: '', holder: '' };
const FORMAT: Record<Field, (value: string) => string> = {
  number: formatCardNumber,
  expiry: formatExpiry,
  cvc: (value) => value.replace(/\D/g, '').slice(0, 3),
  holder: (value) => value,
};
const FAILURES = {
  rejected: "The payments provider couldn't verify this card. Check the number and expiry.",
  unreachable: "We couldn't reach the payments provider. Try again.",
};

type CardStepProps = { provider: CheckoutSettings['paymentsProvider'] };

/** The card form. Its fields live only here: just the provider's token reaches the store. */
export function CardStep({ provider }: CardStepProps) {
  const dispatch = useAppDispatch();
  const saved = useAppSelector((state) => state.checkout.card);
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState<CardErrors>({});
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

  const change = (name: Field) => (event: ChangeEvent<HTMLInputElement>) => {
    const next = { ...fields, [name]: FORMAT[name](event.target.value) };
    setFields(next);
    // Once a message shows, it goes away as soon as the field is fixed.
    if (errors[name]) setErrors({ ...errors, [name]: validateCard(next, new Date())[name] });
  };
  const blur = (name: Field) => () => {
    if (fields[name]) setErrors({ ...errors, [name]: validateCard(fields, new Date())[name] });
  };
  const props = (name: Field) => ({
    value: fields[name],
    error: errors[name],
    onChange: change(name),
    onBlur: blur(name),
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    const found = validateCard(fields, new Date());
    flushSync(() => {
      setErrors(found);
      setFailure(undefined);
    });
    if (Object.keys(found).length > 0) {
      // Fields are in form order, so the first marked one is the first to fix.
      event.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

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
        {...props('number')}
      />
      <div className={styles.pair}>
        <TextField
          label="Expiry"
          placeholder="MM/YY"
          inputMode="numeric"
          autoComplete="cc-exp"
          {...props('expiry')}
        />
        <TextField label="CVC" inputMode="numeric" autoComplete="cc-csc" {...props('cvc')} />
      </div>
      <TextField
        label="Name on card"
        autoComplete="cc-name"
        autoCapitalize="words"
        spellCheck={false}
        {...props('holder')}
      />
      {failure && (
        <p className={styles.failure} role="alert">
          {failure}
        </p>
      )}
    </Step>
  );
}
