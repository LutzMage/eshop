import type { DeliveryDetails } from './checkoutSlice';
import { cleanDelivery, DEPARTMENTS, validateDelivery } from './delivery';

const valid: DeliveryDetails = {
  fullName: 'Ana María Rojas',
  email: 'ana.rojas@example.com',
  phone: '3001234567',
  address: 'Carrera 7 # 45-12',
  addressNotes: '',
  city: 'Bogotá',
  department: 'Bogotá D.C.',
};

describe('DEPARTMENTS', () => {
  it("lists Colombia's 32 departments and Bogotá D.C., once each, in alphabetical order", () => {
    expect(DEPARTMENTS).toHaveLength(33);
    expect(new Set(DEPARTMENTS).size).toBe(33);
    expect(DEPARTMENTS).toContain('Bogotá D.C.');
    expect([...DEPARTMENTS].sort((a, b) => a.localeCompare(b, 'es'))).toEqual(DEPARTMENTS);
  });
});

describe('cleanDelivery', () => {
  it('trims every field and takes the spaces out of the mobile number', () => {
    expect(
      cleanDelivery({
        ...valid,
        fullName: '  Ana María Rojas ',
        phone: ' 300 123 4567 ',
        city: 'Bogotá ',
      }),
    ).toEqual({ ...valid });
  });
});

describe('validateDelivery', () => {
  it('accepts valid details, with or without apartment or notes', () => {
    expect(validateDelivery(valid)).toEqual({});
    expect(validateDelivery({ ...valid, addressNotes: 'Apto 301' })).toEqual({});
  });

  it.each(['josé.rojas+tienda@correo.example.com.co', 'ana_r@mail-co.co'])(
    'accepts the email %s, which the API accepts too',
    (email) => {
      expect(validateDelivery({ ...valid, email })).toEqual({});
    },
  );

  it.each([
    'ana@ex_ample.com',
    'a@b..co',
    'ana.@example.com',
    '.ana@example.com',
    'ana@example.c0',
    'ana@-example.com',
  ])('rejects the email %s, which the API refuses', (email) => {
    expect(validateDelivery({ ...valid, email })).toEqual({
      email: 'Enter an email like name@example.com.',
    });
  });

  it('accepts a mobile number typed with spaces', () => {
    expect(validateDelivery({ ...valid, phone: '300 123 4567' })).toEqual({});
  });

  it.each<[string, Partial<DeliveryDetails>, Partial<Record<keyof DeliveryDetails, string>>]>([
    [
      'an empty form',
      { fullName: '', email: '', phone: '', address: '', city: '', department: '' },
      {
        fullName: 'Enter your full name.',
        email: 'Enter an email like name@example.com.',
        phone: 'Enter a mobile number: 10 digits starting with 3.',
        address: 'Enter the street and number.',
        city: 'Enter the city.',
        department: 'Choose a department.',
      },
    ],
    ['a 2-character name', { fullName: 'Al' }, { fullName: 'Enter your full name.' }],
    ['an 81-character name', { fullName: 'A'.repeat(81) }, { fullName: 'Enter your full name.' }],
    [
      'an email without a domain',
      { email: 'ana@' },
      { email: 'Enter an email like name@example.com.' },
    ],
    [
      'an email with a space',
      { email: 'ana rojas@example.com' },
      { email: 'Enter an email like name@example.com.' },
    ],
    [
      'a 9-digit mobile',
      { phone: '300 123 456' },
      { phone: 'Enter a mobile number: 10 digits starting with 3.' },
    ],
    [
      'a landline',
      { phone: '6012345678' },
      { phone: 'Enter a mobile number: 10 digits starting with 3.' },
    ],
    ['a 4-character address', { address: 'Cra ' }, { address: 'Enter the street and number.' }],
    [
      '121 characters of notes',
      { addressNotes: 'a'.repeat(121) },
      { addressNotes: 'Keep this to 120 characters.' },
    ],
    ['a 1-character city', { city: 'B' }, { city: 'Enter the city.' }],
    [
      'a department not on the list',
      { department: 'Texas' },
      { department: 'Choose a department.' },
    ],
  ])('rejects %s with its message', (_case, change, errors) => {
    expect(validateDelivery({ ...valid, ...change })).toEqual(errors);
  });

  it('lists the invalid fields in form order', () => {
    const errors = validateDelivery({
      ...valid,
      fullName: '',
      addressNotes: 'a'.repeat(121),
      department: '',
    });
    expect(Object.keys(errors)).toEqual(['fullName', 'addressNotes', 'department']);
  });
});
