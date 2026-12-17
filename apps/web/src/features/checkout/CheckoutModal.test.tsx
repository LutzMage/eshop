import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import App from '../../App';
import { createStore } from '../../app/store';
import type { Product } from '../catalog/catalogApi';
import type { CheckoutSettings } from './checkoutApi';
import type { CheckoutState } from './checkoutSlice';
import { PROGRESS_KEY, saveProgressOnChange } from './progress';

const products: Product[] = [
  {
    id: 'kurama',
    slug: 'kurama',
    name: 'Kurama',
    description: 'Amigurumi Kurama 15 CM, algodón',
    priceInCents: 16_000_000,
    currency: 'COP',
    stock: 2,
  },
];
const settings: CheckoutSettings = {
  currency: 'COP',
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_200_000,
  paymentsProvider: {
    publicKey: 'pub_test_abc123',
    cardTokensUrl: 'https://provider.test/v1/tokens/cards',
    acceptance: { token: 'acc', url: 'https://provider.test/policy.pdf' },
    personalData: { token: 'pd', url: 'https://provider.test/data.pdf' },
  },
};
const created = { data: { id: 'tok_test_5113_abc', brand: 'VISA', last_four: '4242' } };
const restored: CheckoutState = {
  step: 'card',
  intent: { productId: 'kurama', quantity: 1 },
  card: null,
  delivery: null,
  customerId: null,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
let provider: () => Promise<Response>;
let settingsReply: () => Promise<Response>;
const urlOf = (input: Parameters<typeof fetch>[0]) =>
  input instanceof Request ? input.url : String(input);
const providerCalls = () =>
  fetchMock.mock.calls.filter(
    ([input]) => urlOf(input) === settings.paymentsProvider.cardTokensUrl,
  );

beforeEach(() => {
  localStorage.clear();
  Object.assign(window, { scrollTo: jest.fn(), matchMedia: () => ({ matches: false }) });
  provider = async () => json(created, 201);
  settingsReply = async () => json(settings);
  fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = urlOf(input);
    if (url.endsWith('/api/v1/products')) return json(products);
    if (url.endsWith('/api/v1/checkout/settings')) return settingsReply();
    if (url === settings.paymentsProvider.cardTokensUrl) return provider();
    throw new Error(`Unexpected request to ${url}`);
  });
});
afterEach(() => fetchMock.mockRestore());

function renderApp(checkout?: CheckoutState) {
  const store = createStore(checkout);
  saveProgressOnChange(store, localStorage);
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
  return store;
}

// A closed <dialog> is hidden, so it has no accessible name to find it by.
const dialog = () => document.querySelector('dialog')!;
// jsdom puts a space before the visually hidden part of the name.
const cardHeading = /^Card details ?, step 1 of 2$/;
const deliveryHeading = /^Delivery details ?, step 2 of 2$/;
const backToCard = /^1 Card ?: back to card details$/;
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const messageFor = (label: string) => {
  const id = field(label).getAttribute('aria-describedby');
  return id ? document.getElementById(id)?.textContent : undefined;
};

async function openCardStep() {
  const store = renderApp();
  await screen.findByRole('heading', { level: 2, name: 'Kurama' });
  press('Add one');
  press('Pay with credit card');
  await screen.findByLabelText('Card number');
  return store;
}

function fillValidCard() {
  type('Card number', '4242424242424242');
  type('Expiry', '0899');
  type('CVC', '123');
  type('Name on card', 'Ana María Rojas');
}

describe('CheckoutModal', () => {
  it('opens at the card step from Pay with the product, quantity and step', async () => {
    await openCardStep();

    expect(dialog().open).toBe(true);
    const hem = within(dialog()).getByText('Kurama').parentElement!;
    expect(hem).toHaveTextContent(/^Kurama2 units\$\s320\.000$/);
    expect(screen.getByRole('heading', { name: cardHeading })).toHaveFocus();
    const steps = within(screen.getByRole('navigation', { name: 'Checkout steps' }));
    expect(steps.getByText('1 Card')).toHaveAttribute('aria-current', 'step');
    expect(steps.getByText('2 Delivery')).not.toHaveAttribute('aria-current');
    expect(steps.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    ['Close checkout', () => press('Close checkout')],
    ['Esc', () => fireEvent(dialog(), new Event('cancel'))],
    ['the browser closing it', () => act(() => dialog().close())],
  ])('%s closes it, forgets the progress and focuses Pay again', async (_how, close) => {
    const store = await openCardStep();
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();

    close();

    expect(dialog().open).toBe(false);
    expect(store.getState().checkout.step).toBe('product');
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(screen.getByRole('button', { name: 'Pay with credit card' })).toHaveFocus();
  });

  it('says when the provider settings fail, and Try again loads the card form', async () => {
    settingsReply = async () => json({ message: 'unavailable' }, 503);
    renderApp();
    await screen.findByRole('heading', { level: 2, name: 'Kurama' });
    press('Pay with credit card');

    const alert = await within(dialog()).findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't reach the payments provider. Try again.");
    expect(screen.queryByLabelText('Card number')).not.toBeInTheDocument();

    settingsReply = async () => json(settings);
    press('Try again');
    expect(await screen.findByLabelText('Card number')).toBeInTheDocument();
  });

  it('shows the number in groups of 4 with the brand logo', async () => {
    await openCardStep();

    type('Card number', '4');
    expect(screen.getByRole('img', { name: 'VISA' })).toBeInTheDocument();
    type('Card number', '51');
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
    type('Card number', '2221');
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
    type('Card number', '6011');
    expect(within(dialog()).queryByRole('img')).not.toBeInTheDocument();

    type('Card number', '4242424242424242');
    expect(field('Card number').value).toBe('4242 4242 4242 4242');
    type('Expiry', '0828');
    expect(field('Expiry').value).toBe('08/28');
  });

  it('shows every message under its field on Continue and focuses the first invalid one', async () => {
    await openCardStep();
    type('Card number', '4242 4242 4242 424');
    type('Expiry', '13/28');
    type('CVC', '12');
    type('Name on card', 'Ana ');

    press('Continue to delivery');

    expect(messageFor('Card number')).toBe('Enter the 16 digits on the front of your card.');
    expect(messageFor('Expiry')).toBe('Enter the expiry as MM/YY.');
    expect(messageFor('CVC')).toBe('Enter the 3 digits on the back of your card.');
    expect(messageFor('Name on card')).toBe('Enter the name as it appears on the card.');
    expect(field('Card number')).toHaveFocus();
    expect(field('Card number')).toHaveAttribute('aria-invalid', 'true');
    expect(providerCalls()).toHaveLength(0);
  });

  it.each([
    [
      'a failed checksum',
      'Card number',
      '4242 4242 4242 4241',
      "This card number isn't valid. Check for a typo.",
    ],
    ['another brand', 'Card number', '6011 1111 1111 1117', 'We accept VISA and Mastercard.'],
    ['an expired month', 'Expiry', '01/20', 'This card has expired.'],
  ])('rejects %s and focuses its field', async (_case, label, value, message) => {
    await openCardStep();
    fillValidCard();
    type(label, value);

    press('Continue to delivery');

    expect(messageFor(label)).toBe(message);
    expect(field(label)).toHaveFocus();
  });

  it('checks a field when it loses focus and clears the message once fixed', async () => {
    await openCardStep();
    fireEvent.blur(field('CVC'));
    expect(messageFor('CVC')).toBeUndefined();

    type('CVC', '12');
    fireEvent.blur(field('CVC'));
    expect(messageFor('CVC')).toBe('Enter the 3 digits on the back of your card.');

    type('CVC', '123');
    expect(messageFor('CVC')).toBeUndefined();
    expect(field('CVC')).not.toHaveAttribute('aria-invalid');
  });

  it('sends the card once, keeps only the token and opens the delivery step', async () => {
    let answer!: (response: Response) => void;
    provider = () => new Promise((resolve) => (answer = resolve));
    const store = await openCardStep();
    fillValidCard();

    press('Continue to delivery');
    const busy = screen.getByRole('button', { name: 'Checking your card…' });
    expect(busy.closest('form')).toHaveAttribute('aria-busy', 'true');
    press('Checking your card…');
    expect(providerCalls()).toHaveLength(1);

    await act(async () => answer(json(created, 201)));

    expect(store.getState().checkout).toMatchObject({
      step: 'delivery',
      card: { token: 'tok_test_5113_abc', brand: 'VISA', lastFour: '4242' },
    });
    expect(localStorage.getItem(PROGRESS_KEY)).not.toContain('4242424242424242');
    expect(screen.getByRole('heading', { name: deliveryHeading })).toHaveFocus();
    expect(screen.getByText('2 Delivery')).toHaveAttribute('aria-current', 'step');
  });

  it('goes back with the "1 Card" label to the saved card, and can swap it', async () => {
    const store = await openCardStep();
    fillValidCard();
    press('Continue to delivery');
    await screen.findByRole('heading', { name: deliveryHeading });

    press(backToCard);

    expect(screen.getByText('VISA ending in 4242')).toBeInTheDocument();
    expect(screen.queryByLabelText('Card number')).not.toBeInTheDocument();

    press('Continue to delivery');
    expect(store.getState().checkout.step).toBe('delivery');
    expect(providerCalls()).toHaveLength(1);

    press(backToCard);
    press('Use a different card');
    expect(store.getState().checkout.card).toBeNull();
    expect(field('Card number')).toHaveValue('');
    expect(field('Card number')).toHaveFocus();
  });

  it.each([
    [
      'rejects the card',
      async () => json({ error: { type: 'INPUT_VALIDATION_ERROR' } }, 422),
      "The payments provider couldn't verify this card. Check the number and expiry.",
    ],
    [
      'is blocked',
      () => Promise.reject(new TypeError('Failed to fetch')),
      "We couldn't reach the payments provider. Try again.",
    ],
  ])('says so when the provider %s and keeps what was typed', async (_case, reply, message) => {
    provider = reply;
    const store = await openCardStep();
    fillValidCard();

    press('Continue to delivery');

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message);
    expect(field('Card number')).toHaveValue('4242 4242 4242 4242');
    expect(field('Name on card')).toHaveValue('Ana María Rojas');
    expect(screen.getByRole('button', { name: 'Continue to delivery' })).toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('card');
  });

  it('reopens restored progress at its step', async () => {
    renderApp(restored);
    expect(await screen.findByLabelText('Card number')).toBeInTheDocument();
    expect(dialog().open).toBe(true);
  });

  it('closes restored progress whose product is gone', async () => {
    const store = renderApp({ ...restored, intent: { productId: 'sold-elsewhere', quantity: 1 } });
    await screen.findByRole('heading', { level: 2, name: 'Kurama' });
    expect(store.getState().checkout.step).toBe('product');
    expect(dialog().open).toBe(false);
  });
});
