import type { AppStore } from '../../app/store';
import type { CheckoutState, CheckoutStep } from './checkoutSlice';

export const PROGRESS_KEY = 'yuno:checkout';
// 2 added the payment; progress in the older shape is discarded.
const VERSION = 2;
const MAX_AGE_MS = 30 * 60_000;

/** Saves the checkout to survive a refresh, or removes it once back on the product page. */
export function saveProgress(storage: Storage, checkout: CheckoutState, now: number): void {
  try {
    if (checkout.step === 'product') storage.removeItem(PROGRESS_KEY);
    else
      storage.setItem(PROGRESS_KEY, JSON.stringify({ version: VERSION, savedAt: now, checkout }));
  } catch {
    // Storage full or blocked: the checkout still works, it just won't survive a refresh.
  }
}

/** The saved checkout if it is recent, this version's and complete for its step; else nothing. */
export function loadProgress(storage: Storage, now: number): CheckoutState | undefined {
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (raw === null) return undefined;
    const saved = parse(raw);
    const age = now - Number(saved?.savedAt);
    if (saved?.version === VERSION && age >= 0 && age < MAX_AGE_MS && isComplete(saved.checkout)) {
      return saved.checkout;
    }
    storage.removeItem(PROGRESS_KEY);
  } catch {
    // Storage blocked: start on the product page.
  }
  return undefined;
}

/** Saves the checkout slice, and only it, each time it changes. */
export function saveProgressOnChange(
  store: Pick<AppStore, 'getState' | 'subscribe'>,
  storage: Storage,
  clock: () => number = Date.now,
): () => void {
  let last = store.getState().checkout;
  return store.subscribe(() => {
    const { checkout } = store.getState();
    if (checkout === last) return;
    last = checkout;
    saveProgress(storage, checkout, clock());
  });
}

type Saved = { version?: unknown; savedAt?: unknown; checkout?: CheckoutState };

function parse(raw: string): Saved | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}

// Each step needs what the steps before it collected, so a restored screen never misses data.
const needs: Record<Exclude<CheckoutStep, 'product'>, (keyof CheckoutState)[]> = {
  card: ['intent'],
  delivery: ['intent', 'card'],
  summary: ['intent', 'card', 'delivery', 'customerId'],
  payment: ['intent', 'delivery', 'customerId', 'payment'],
};

function isComplete(checkout: CheckoutState | undefined): checkout is CheckoutState {
  if (!checkout || !Object.hasOwn(needs, checkout.step)) return false;
  if (!needs[checkout.step as keyof typeof needs].every((key) => checkout[key])) return false;
  // Sending the order again after a refresh needs the card token; once placed, it doesn't.
  return checkout.step !== 'payment' || !!checkout.payment?.transactionId || !!checkout.card;
}
