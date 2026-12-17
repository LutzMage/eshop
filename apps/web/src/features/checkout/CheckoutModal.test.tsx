import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import App from '../../App';
import { createStore } from '../../app/store';
import { formatCop } from '../../shared/formatCop';
import type { Product } from '../catalog/catalogApi';
import type { CheckoutSettings } from './checkoutApi';
import { type CheckoutState, paymentRequested } from './checkoutSlice';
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
  {
    id: 'cotton-bunny',
    slug: 'cotton-bunny',
    name: 'Cotton Bunny',
    description: 'Amigurumi conejito 12 cm de alto',
    priceInCents: 5_000_000,
    currency: 'COP',
    stock: 4,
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
let customersReply: () => Promise<Response>;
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
  customersReply = async () => json({ id: 'c1' }, 201);
  fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = urlOf(input);
    if (url.endsWith('/api/v1/products')) return json(products);
    if (url.endsWith('/api/v1/checkout/settings')) return settingsReply();
    if (url === settings.paymentsProvider.cardTokensUrl) return provider();
    if (url.endsWith('/api/v1/customers')) return customersReply();
    throw new Error(`Unexpected request to ${url}`);
  });
});
afterEach(() => fetchMock.mockRestore());

function renderApp(checkout?: CheckoutState) {
  const store = createStore(checkout);
  jest.spyOn(store, 'dispatch');
  saveProgressOnChange(store, localStorage);
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
  return store;
}

const card = { token: 'tok_test_5113_abc', brand: 'VISA', lastFour: '4242' } as const;
const atDelivery: CheckoutState = { ...restored, step: 'delivery', card };
const ana = {
  fullName: 'Ana María Rojas',
  email: 'ana.rojas@example.com',
  phone: '3001234567',
  address: 'Carrera 7 # 45-12',
  addressNotes: 'Apto 301',
  city: 'Bogotá',
  department: 'Bogotá D.C.',
};
const customersCalls = () =>
  fetchMock.mock.calls.filter(([input]) => urlOf(input).endsWith('/api/v1/customers'));

function fillValidDelivery() {
  type('Full name', '  Ana María Rojas ');
  type('Email', 'ana.rojas@example.com');
  type('Mobile', '300 123 4567');
  type('Address', 'Carrera 7 # 45-12');
  type('Apartment or notes (optional)', 'Apto 301');
  type('City', 'Bogotá');
  type('Department', 'Bogotá D.C.');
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

  it('closes restored progress asking for more than is in stock now', async () => {
    const store = renderApp({ ...restored, intent: { productId: 'kurama', quantity: 3 } });
    await screen.findByRole('heading', { level: 2, name: 'Kurama' });
    await waitFor(() => expect(store.getState().checkout.step).toBe('product'));
    expect(dialog().open).toBe(false);
  });

  it("features the restored checkout's product, so closing returns to its Pay button", async () => {
    renderApp({ ...restored, intent: { productId: 'cotton-bunny', quantity: 3 } });
    await screen.findByLabelText('Card number');

    press('Close checkout');

    expect(screen.getByRole('heading', { level: 2, name: 'Cotton Bunny' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay with credit card' })).toHaveFocus();
  });
});

describe('Delivery step', () => {
  async function openDeliveryStep(checkout = atDelivery) {
    const store = renderApp(checkout);
    await screen.findByLabelText('Full name');
    return store;
  }

  it('shows a message under each invalid field, lets the notes stay empty and lists 33 departments', async () => {
    await openDeliveryStep();
    type('Full name', 'Al');
    type('Email', 'ana@');
    type('Mobile', '300 123 456');
    type('Address', 'Cra');
    type('City', 'B');

    press('Continue to summary');

    expect(messageFor('Full name')).toBe('Enter your full name.');
    expect(messageFor('Email')).toBe('Enter an email like name@example.com.');
    expect(messageFor('Mobile')).toBe('Enter a mobile number: 10 digits starting with 3.');
    expect(messageFor('Address')).toBe('Enter the street and number.');
    expect(messageFor('Apartment or notes (optional)')).toBeUndefined();
    expect(messageFor('City')).toBe('Enter the city.');
    expect(messageFor('Department')).toBe('Choose a department.');
    expect(field('Full name')).toHaveFocus();
    expect(customersCalls()).toHaveLength(0);

    const departments = field('Department') as unknown as HTMLSelectElement;
    expect([...departments.options].filter((option) => option.value)).toHaveLength(33);
  });

  it('saves only the name, email and mobile, then moves on to the summary', async () => {
    let answer!: (response: Response) => void;
    customersReply = () => new Promise((resolve) => (answer = resolve));
    const store = await openDeliveryStep();
    fillValidDelivery();

    press('Continue to summary');
    const busy = screen.getByRole('button', { name: 'Saving your details…' });
    expect(busy.closest('form')).toHaveAttribute('aria-busy', 'true');
    press('Saving your details…');
    // RTK Query sends the request a tick after the click.
    await waitFor(() => expect(customersCalls()).toHaveLength(1));

    const request = customersCalls()[0][0] as Request;
    expect(request.method).toBe('POST');
    expect(await request.json()).toEqual({
      fullName: 'Ana María Rojas',
      email: 'ana.rojas@example.com',
      phone: '3001234567',
    });

    await act(async () => answer(json({ id: 'c1', ...ana }, 201)));

    expect(customersCalls()).toHaveLength(1);

    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      delivery: ana,
      customerId: 'c1',
    });
    expect(screen.getByRole('heading', { name: 'Order summary' })).toHaveFocus();
  });

  it("says so when the details can't be saved, and keeps them", async () => {
    customersReply = async () => json({ message: 'unavailable' }, 503);
    const store = await openDeliveryStep();
    fillValidDelivery();

    press('Continue to summary');

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      "We couldn't save your details. Try again.",
    );
    expect(field('Mobile')).toHaveValue('300 123 4567');
    expect(field('Department')).toHaveValue('Bogotá D.C.');
    expect(store.getState().checkout.step).toBe('delivery');
  });

  it('keeps what was typed, before Continue, in the saved progress and after "1 Card"', async () => {
    await openDeliveryStep();
    type('Full name', 'Ana María Rojas');
    type('Department', 'Bogotá D.C.');

    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!).checkout.delivery).toMatchObject({
      fullName: 'Ana María Rojas',
      department: 'Bogotá D.C.',
    });
    press(backToCard);
    press('Continue to delivery');
    expect(await screen.findByLabelText('Full name')).toHaveValue('Ana María Rojas');
    expect(field('Department')).toHaveValue('Bogotá D.C.');
  });

  it('points at the email when our API refuses the details', async () => {
    customersReply = async () => json({ message: ['email must be an email'] }, 400);
    await openDeliveryStep();
    fillValidDelivery();

    press('Continue to summary');

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      "This email wasn't accepted. Check it for a typo.",
    );
  });

  it('does not blame the email when our API refuses another field', async () => {
    customersReply = async () =>
      json({ message: ['phone must be a Colombian mobile: 10 digits starting with 3'] }, 400);
    await openDeliveryStep();
    fillValidDelivery();

    press('Continue to summary');

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      "We couldn't save these details. Check them and try again.",
    );
  });

  it('fills the fields back in from restored progress', async () => {
    await openDeliveryStep({ ...atDelivery, delivery: ana, customerId: 'c1' });

    expect(field('Full name')).toHaveValue('Ana María Rojas');
    expect(field('Apartment or notes (optional)')).toHaveValue('Apto 301');
    expect(field('Department')).toHaveValue('Bogotá D.C.');
  });
});

describe('Summary', () => {
  const atSummary: CheckoutState = {
    step: 'summary',
    intent: { productId: 'kurama', quantity: 2 },
    card,
    delivery: ana,
    customerId: 'c1',
  };
  const payLabel = `Pay ${formatCop(33_500_000)}`;
  const amountOf = (label: string) =>
    within(dialog()).getByText(label).nextElementSibling?.textContent;
  const policy = () => screen.getByRole('checkbox', { name: /end-user policy/ });
  const personalData = () => screen.getByRole('checkbox', { name: /personal data/ });
  const paid = (store: ReturnType<typeof renderApp>) =>
    jest.mocked(store.dispatch).mock.calls.filter(([action]) => paymentRequested.match(action));

  async function openSummary(checkout = atSummary) {
    const store = renderApp(checkout);
    await screen.findByRole('button', { name: payLabel });
    return store;
  }

  it('shows the amounts, the card and the address, and Pay shows the total', async () => {
    await openSummary();

    expect(dialog().open).toBe(true);
    expect(screen.getByRole('heading', { name: 'Order summary' })).toHaveFocus();
    expect(amountOf('Kurama, 2 units')).toBe(formatCop(32_000_000));
    expect(amountOf('Base fee')).toBe(formatCop(300_000));
    expect(amountOf('Delivery fee')).toBe(formatCop(1_200_000));
    expect(amountOf('Total')).toBe(formatCop(33_500_000));
    expect(amountOf('Paying with')).toMatch(/VISA ending in 4242$/);
    expect(amountOf('Delivering to')).toBe(
      'Ana María Rojas, Carrera 7 # 45-12, Apto 301, Bogotá, Bogotá D.C.',
    );
  });

  it('says when the provider settings fail, and Try again shows the amounts', async () => {
    settingsReply = async () => json({ message: 'unavailable' }, 503);
    renderApp(atSummary);

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      "We couldn't reach the payments provider. Try again.",
    );
    settingsReply = async () => json(settings);
    press('Try again');
    expect(await screen.findByRole('button', { name: payLabel })).toBeInTheDocument();
  });

  it('links each document in a new tab', async () => {
    await openSummary();

    for (const [name, url] of [
      ['end-user policy', settings.paymentsProvider.acceptance.url],
      ['personal data', settings.paymentsProvider.personalData.url],
    ]) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', url);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('asks for both documents before paying, focusing the first unticked box', async () => {
    const store = await openSummary();

    press(payLabel);
    expect(screen.getByText('Accept both documents to pay.')).toBeInTheDocument();
    expect(policy()).toHaveFocus();
    expect(policy()).toHaveAttribute('aria-invalid', 'true');

    fireEvent.click(policy());
    press(payLabel);
    expect(personalData()).toHaveFocus();
    expect(paid(store)).toHaveLength(0);

    fireEvent.click(personalData());
    expect(screen.queryByText('Accept both documents to pay.')).not.toBeInTheDocument();
  });

  it('pays once with both documents accepted, sending both tokens', async () => {
    const store = await openSummary();
    fireEvent.click(policy());
    fireEvent.click(personalData());

    press(payLabel);
    press(payLabel);

    expect(paid(store).map(([action]) => action)).toEqual([
      paymentRequested({ acceptanceToken: 'acc', personalDataToken: 'pd' }),
    ]);
  });

  it('goes back to the delivery step with the details filled in', async () => {
    const store = await openSummary();

    press('Back to delivery');

    expect(screen.getByRole('heading', { name: deliveryHeading })).toHaveFocus();
    expect(field('Full name')).toHaveValue('Ana María Rojas');
    expect(store.getState().checkout.step).toBe('delivery');
  });

  it('closes, forgets the progress and focuses Pay again', async () => {
    const store = await openSummary();

    press('Close checkout');

    expect(dialog().open).toBe(false);
    expect(store.getState().checkout.step).toBe('product');
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(screen.getByRole('button', { name: 'Pay with credit card' })).toHaveFocus();
  });

  it('closes restored progress whose product is gone', async () => {
    const store = renderApp({ ...atSummary, intent: { productId: 'sold-elsewhere', quantity: 1 } });
    await screen.findByRole('heading', { level: 2, name: 'Kurama' });

    expect(store.getState().checkout.step).toBe('product');
    expect(dialog().open).toBe(false);
  });

  it('never lets the card number or CVC reach the store, the saved progress or our API', async () => {
    const store = await openCardStep();
    type('Card number', '4242424242424242');
    type('Expiry', '0899');
    type('CVC', '987');
    type('Name on card', 'Ana María Rojas');
    press('Continue to delivery');
    await screen.findByLabelText('Full name');
    fillValidDelivery();
    press('Continue to summary');
    await screen.findByRole('button', { name: payLabel });
    fireEvent.click(policy());
    fireEvent.click(personalData());
    press(/^Pay \$/);

    // Every string anywhere in a value, so the CVC can be matched whole, not inside a timestamp.
    const strings = (value: unknown): string[] =>
      typeof value === 'string'
        ? [value]
        : value && typeof value === 'object'
          ? Object.values(value).flatMap(strings)
          : [];
    const leaks = (value: unknown) =>
      strings(value).filter((text) => /4242\s?4242\s?4242\s?4242/.test(text) || text === '987');

    const ourRequests = fetchMock.mock.calls
      .map(([input]) => input as Request)
      .filter(
        (request) => request instanceof Request && new URL(request.url).pathname.startsWith('/api'),
      );
    const bodies = await Promise.all(ourRequests.map((request) => request.clone().text()));

    expect(paid(store)).toHaveLength(1);
    // The checks below look at real data: the customer was sent, the token was saved.
    expect(bodies.join()).toContain('ana.rojas@example.com');
    expect(store.getState().checkout.card?.token).toBe(created.data.id);
    expect(leaks(jest.mocked(store.dispatch).mock.calls)).toEqual([]);
    expect(leaks(store.getState())).toEqual([]);
    expect(leaks(JSON.parse(localStorage.getItem(PROGRESS_KEY)!))).toEqual([]);
    expect(leaks([ourRequests.map((request) => request.url), bodies])).toEqual([]);
    expect(bodies.join()).not.toMatch(/cvc|987/);
  });
});
