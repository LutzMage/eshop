import type { DeliveryDetails } from './checkoutSlice';

export type DeliveryErrors = Partial<Record<keyof DeliveryDetails, string>>;

/** Colombia's 32 departments and Bogotá D.C. */
export const DEPARTMENTS: readonly string[] = [
  'Amazonas',
  'Antioquia',
  'Arauca',
  'Atlántico',
  'Bogotá D.C.',
  'Bolívar',
  'Boyacá',
  'Caldas',
  'Caquetá',
  'Casanare',
  'Cauca',
  'Cesar',
  'Chocó',
  'Córdoba',
  'Cundinamarca',
  'Guainía',
  'Guaviare',
  'Huila',
  'La Guajira',
  'Magdalena',
  'Meta',
  'Nariño',
  'Norte de Santander',
  'Putumayo',
  'Quindío',
  'Risaralda',
  'San Andrés y Providencia',
  'Santander',
  'Sucre',
  'Tolima',
  'Valle del Cauca',
  'Vaupés',
  'Vichada',
];

/** What gets saved and sent: every field trimmed, the mobile number without spaces. */
export function cleanDelivery(fields: DeliveryDetails): DeliveryDetails {
  const trimmed = Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [name, value.trim()]),
  ) as DeliveryDetails;
  return { ...trimmed, phone: trimmed.phone.replace(/\s/g, '') };
}

// Like the API's IsEmail: dot-separated local part, hyphen-free label edges, a letters-only TLD.
const EMAIL =
  /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*@([\p{L}\p{N}]+(-+[\p{L}\p{N}]+)*\.)+\p{L}{2,}$/u;
const within = (value: string, min: number, max: number) =>
  value.length >= min && value.length <= max;

/** One message per invalid field, in form order. The API checks name, email and mobile again. */
export function validateDelivery(fields: DeliveryDetails): DeliveryErrors {
  const f = cleanDelivery(fields);
  const errors: DeliveryErrors = {};
  if (!within(f.fullName, 3, 80)) errors.fullName = 'Enter your full name.';
  if (f.email.length > 254 || !EMAIL.test(f.email)) {
    errors.email = 'Enter an email like name@example.com.';
  }
  if (!/^3\d{9}$/.test(f.phone)) errors.phone = 'Enter a mobile number: 10 digits starting with 3.';
  if (!within(f.address, 5, 120)) errors.address = 'Enter the street and number.';
  if (f.addressNotes.length > 120) errors.addressNotes = 'Keep this to 120 characters.';
  if (!within(f.city, 2, 60)) errors.city = 'Enter the city.';
  if (!DEPARTMENTS.includes(f.department)) errors.department = 'Choose a department.';
  return errors;
}
