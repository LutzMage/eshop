export interface Customer {
  readonly id: string;
  readonly fullName: string;
  /** Normalized with `normalizeEmail`; one customer per email. */
  readonly email: string;
  /** Colombian mobile: 10 digits starting with 3. */
  readonly phone: string;
}

export type CustomerDetails = Omit<Customer, 'id'>;

/** Emails compare without surrounding spaces and case, so `Ana@X.com` and `ana@x.com` are one buyer. */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
