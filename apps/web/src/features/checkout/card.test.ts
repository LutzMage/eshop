import {
  type CardFields,
  detectBrand,
  formatCardNumber,
  formatExpiry,
  luhnValid,
  validateCard,
} from './card';

const today = new Date(2026, 11, 16); // December 2026
const valid: CardFields = {
  number: '4242 4242 4242 4242',
  expiry: '08/28',
  cvc: '123',
  holder: 'Ana María Rojas',
};

describe('detectBrand', () => {
  it.each([
    ['4', 'VISA'],
    ['4242 4242 4242 4242', 'VISA'],
    ['51', 'MASTERCARD'],
    ['55', 'MASTERCARD'],
    ['2221', 'MASTERCARD'],
    ['2720 9900', 'MASTERCARD'],
    ['', null],
    ['5', null],
    ['50', null],
    ['56', null],
    ['222', null],
    ['2220', null],
    ['2721', null],
    ['6011', null],
  ])('%p is %p', (number, brand) => {
    expect(detectBrand(number)).toBe(brand);
  });
});

describe('luhnValid', () => {
  it.each([
    ['4242424242424242', true],
    ['5555555555554444', true],
    ['6011111111111117', true],
    ['4242424242424241', false],
    ['', false],
  ])('%p is %p', (digits, expected) => {
    expect(luhnValid(digits)).toBe(expected);
  });
});

describe('formatCardNumber', () => {
  it.each([
    ['4242424242424242', '4242 4242 4242 4242'],
    ['4242-4242 42x42', '4242 4242 4242'],
    ['42424', '4242 4'],
    ['4242', '4242'],
    ['42424242424242429999', '4242 4242 4242 4242'],
  ])('%p shows as %p', (typed, shown) => {
    expect(formatCardNumber(typed)).toBe(shown);
  });
});

describe('formatExpiry', () => {
  it.each([
    ['0', '0'],
    ['08', '08'],
    ['082', '08/2'],
    ['0828', '08/28'],
    ['08/28', '08/28'],
    ['08/', '08'],
    ['08/2028', '08/28'],
    ['08 / 2028', '08/28'],
    ['082028', '08/20'],
    ['1/', '01'],
    ['1/29', '01/29'],
    ['1/2029', '01/29'],
  ])('%p shows as %p', (typed, shown) => {
    expect(formatExpiry(typed)).toBe(shown);
  });
});

describe('validateCard', () => {
  it('accepts a valid VISA and a valid Mastercard', () => {
    expect(validateCard(valid, today)).toEqual({});
    expect(validateCard({ ...valid, number: '5555 5555 5555 4444' }, today)).toEqual({});
    expect(validateCard({ ...valid, number: '2223 0000 4840 0011' }, today)).toEqual({});
  });

  it('accepts a card expiring this month', () => {
    expect(validateCard({ ...valid, expiry: '12/26' }, today)).toEqual({});
  });

  it.each<[string, Partial<CardFields>, Partial<Record<keyof CardFields, string>>]>([
    [
      'an empty form',
      { number: '', expiry: '', cvc: '', holder: '' },
      {
        number: 'Enter the 16 digits on the front of your card.',
        expiry: 'Enter the expiry as MM/YY.',
        cvc: 'Enter the 3 digits on the back of your card.',
        holder: 'Enter the name as it appears on the card.',
      },
    ],
    [
      '15 digits',
      { number: '4242 4242 4242 424' },
      { number: 'Enter the 16 digits on the front of your card.' },
    ],
    [
      'a failed checksum',
      { number: '4242 4242 4242 4241' },
      { number: "This card number isn't valid. Check for a typo." },
    ],
    [
      'another brand',
      { number: '6011 1111 1111 1117' },
      { number: 'We accept VISA and Mastercard.' },
    ],
    ['an expired month', { expiry: '11/26' }, { expiry: 'This card has expired.' }],
    ['an expired year', { expiry: '12/25' }, { expiry: 'This card has expired.' }],
    ['month 13', { expiry: '13/28' }, { expiry: 'Enter the expiry as MM/YY.' }],
    ['month 00', { expiry: '00/28' }, { expiry: 'Enter the expiry as MM/YY.' }],
    ['a half-typed expiry', { expiry: '08/2' }, { expiry: 'Enter the expiry as MM/YY.' }],
    ['a 2-digit CVC', { cvc: '12' }, { cvc: 'Enter the 3 digits on the back of your card.' }],
    [
      'a 4-character name',
      { holder: 'Ana ' },
      { holder: 'Enter the name as it appears on the card.' },
    ],
    [
      'a name with digits',
      { holder: 'Ana Rojas 2' },
      { holder: 'Enter the name as it appears on the card.' },
    ],
    [
      'a 61-character name',
      { holder: 'A'.repeat(61) },
      { holder: 'Enter the name as it appears on the card.' },
    ],
  ])('rejects %s with its message', (_case, change, errors) => {
    expect(validateCard({ ...valid, ...change }, today)).toEqual(errors);
  });

  it('accepts names with accents, apostrophes, hyphens and dots', () => {
    expect(validateCard({ ...valid, holder: "José O'Neil-Ruíz Jr." }, today)).toEqual({});
  });

  it('lists the invalid fields in form order', () => {
    const errors = validateCard({ number: '', expiry: '', cvc: '', holder: '' }, today);
    expect(Object.keys(errors)).toEqual(['number', 'expiry', 'cvc', 'holder']);
  });
});
