export type CardBrand = 'VISA' | 'MASTERCARD';
export type CardFields = { number: string; expiry: string; cvc: string; holder: string };
export type CardErrors = Partial<Record<keyof CardFields, string>>;

export const BRAND_NAMES: Record<CardBrand, string> = { VISA: 'VISA', MASTERCARD: 'Mastercard' };

const digitsOf = (value: string) => value.replace(/\D/g, '');

/** VISA starts with 4; Mastercard with 51–55 or 2221–2720. */
export function detectBrand(number: string): CardBrand | null {
  const digits = digitsOf(number);
  if (digits.startsWith('4')) return 'VISA';
  const two = Number(digits.slice(0, 2));
  const four = Number(digits.slice(0, 4));
  if ((two >= 51 && two <= 55) || (digits.length >= 4 && four >= 2221 && four <= 2720)) {
    return 'MASTERCARD';
  }
  return null;
}

export function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** Up to 16 digits, in groups of 4. */
export const formatCardNumber = (value: string) =>
  digitsOf(value)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** MM/YY, adding the slash after the month. */
export function formatExpiry(value: string): string {
  // A slash after one digit means a one-digit month: "1/29" is January.
  const padded = value.replace(/^\s*(\d)\s*\//, '0$1/');
  // Autofill can bring a 4-digit year.
  const full = padded.match(/^\s*(\d{2})\s*\/\s*\d{2}(\d{2})\s*$/);
  const digits = full ? full[1] + full[2] : digitsOf(padded).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

const HOLDER = /^[\p{L} '.-]{5,60}$/u;

/** One message per invalid field, in form order; empty when the card can be sent. */
export function validateCard(fields: CardFields, today: Date): CardErrors {
  const errors: CardErrors = {};

  const digits = digitsOf(fields.number);
  if (digits.length !== 16) errors.number = 'Enter the 16 digits on the front of your card.';
  else if (!luhnValid(digits)) errors.number = "This card number isn't valid. Check for a typo.";
  else if (!detectBrand(digits)) errors.number = 'We accept VISA and Mastercard.';

  const expiry = fields.expiry.match(/^(\d{2})\/(\d{2})$/);
  const month = Number(expiry?.[1]);
  if (!expiry || month < 1 || month > 12) errors.expiry = 'Enter the expiry as MM/YY.';
  else if (
    (2000 + Number(expiry[2])) * 12 + month <
    today.getFullYear() * 12 + today.getMonth() + 1
  ) {
    errors.expiry = 'This card has expired.';
  }

  if (!/^\d{3}$/.test(fields.cvc)) errors.cvc = 'Enter the 3 digits on the back of your card.';
  if (!HOLDER.test(fields.holder.trim()))
    errors.holder = 'Enter the name as it appears on the card.';

  return errors;
}
