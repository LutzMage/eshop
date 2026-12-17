/** A document the customer must accept before paying, signed by the payments provider. */
export interface Acceptance {
  /** Proof of the version accepted; the charge in spec 003 sends it back to the provider. */
  readonly token: string;
  /** Where the customer reads the document. */
  readonly url: string;
}

/** What the browser needs from the provider to pay: where to send the card, and the terms. */
export interface ProviderCheckout {
  readonly publicKey: string;
  readonly cardTokensUrl: string;
  readonly acceptance: Acceptance;
  readonly personalData: Acceptance;
}

export interface CheckoutSettings {
  readonly currency: 'COP';
  /** Integer COP cents, added to every order. */
  readonly baseFeeInCents: number;
  /** Integer COP cents, flat for all of Colombia. */
  readonly deliveryFeeInCents: number;
  readonly paymentsProvider: ProviderCheckout;
}
