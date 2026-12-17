import type { CardFields } from './card';
import type { CheckoutSettings } from './checkoutApi';
import type { SavedCard } from './checkoutSlice';

export type TokenizeResult =
  { ok: true; card: SavedCard } | { ok: false; reason: 'rejected' | 'unsupported' | 'unreachable' };

type Provider = Pick<CheckoutSettings['paymentsProvider'], 'publicKey' | 'cardTokensUrl'>;

/**
 * Sends the card straight to the payments provider. A plain fetch on purpose: a thunk or an
 * RTK Query mutation would keep the card number in the store.
 */
export async function tokenizeCard(
  { publicKey, cardTokensUrl }: Provider,
  fields: CardFields,
): Promise<TokenizeResult> {
  const [month, year] = fields.expiry.split('/');
  let response: Response;
  try {
    response = await fetch(cardTokensUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${publicKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        number: fields.number.replace(/\D/g, ''),
        cvc: fields.cvc,
        exp_month: month,
        exp_year: year,
        card_holder: fields.holder.trim(),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  // 400, 402 and 422 are the provider refusing the card; anything else (a bad key, rate limits) isn't the card.
  if (!response.ok) {
    return {
      ok: false,
      reason: [400, 402, 422].includes(response.status) ? 'rejected' : 'unreachable',
    };
  }

  const data = await response
    .json()
    .then((body) => body?.data)
    .catch(() => undefined);
  if (typeof data?.id !== 'string' || !/^\d{4}$/.test(data.last_four)) {
    return { ok: false, reason: 'unreachable' };
  }
  const brand = String(data.brand).toUpperCase();
  if (brand !== 'VISA' && brand !== 'MASTERCARD') return { ok: false, reason: 'unsupported' };
  return { ok: true, card: { token: data.id, brand, lastFour: data.last_four } };
}
