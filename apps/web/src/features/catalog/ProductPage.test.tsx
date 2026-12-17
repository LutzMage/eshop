import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from '../../app/store';
import { catalogApi, type Product } from './catalogApi';
import { ProductPage } from './ProductPage';

const products: Product[] = [
  {
    id: 'tote',
    slug: 'star-chart-tote',
    name: 'Star chart tote',
    description: 'Canvas tote.',
    priceInCents: 5_800_000,
    currency: 'COP',
    stock: 0,
  },
  {
    id: 'mug',
    slug: 'moon-mug',
    name: 'Moon mug',
    description: 'Holds 350 ml of tea.',
    priceInCents: 4_800_000,
    currency: 'COP',
    stock: 7,
  },
  {
    id: 'cat',
    slug: 'crocheted-familiar',
    name: 'Crocheted familiar',
    description: 'A palm-sized cat.',
    priceInCents: 6_500_000,
    currency: 'COP',
    stock: 2,
  },
];

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
let reduceMotion: boolean;
const scrollTo = jest.fn();

beforeEach(() => {
  reduceMotion = false;
  scrollTo.mockClear();
  Object.assign(window, { scrollTo, matchMedia: () => ({ matches: reduceMotion }) });
  fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => json(products));
});
afterEach(() => fetchMock.mockRestore());

function renderPage() {
  const store = createStore();
  render(
    <Provider store={store}>
      <ProductPage />
    </Provider>,
  );
  return store;
}

const findFeatured = (name: string) => screen.findByRole('heading', { level: 2, name });
const quantity = () =>
  within(screen.getByRole('group', { name: 'Quantity' })).getByRole('status').textContent;
const press = (name: string | RegExp, times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole('button', { name }));
};

describe('ProductPage', () => {
  it('shows the loading state, then features the first product in stock and lists the rest', async () => {
    renderPage();
    expect(screen.getByText('Loading the workshop…')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'true');

    await findFeatured('Moon mug');
    expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    expect((fetchMock.mock.calls[0][0] as Request).url).toBe('http://localhost/api/v1/products');
    expect(screen.getByText('Holds 350 ml of tea.')).toBeInTheDocument();
    expect(screen.getByText('7 left')).toBeInTheDocument();
    expect(screen.getByText(/^\$\s48\.000$/)).toBeInTheDocument();
    expect(quantity()).toBe('1');

    const list = screen.getByRole('region', { name: 'More from the workshop' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.textContent),
    ).toEqual([
      expect.stringMatching(/^Star chart tote\$\s58\.000Sold out$/),
      expect.stringMatching(/^Crocheted familiar\$\s65\.0002 left$/),
    ]);
  });

  it('keeps the quantity between 1 and the stock', async () => {
    renderPage();
    await findFeatured('Moon mug');
    press('Remove one');
    expect(quantity()).toBe('1');

    press(/Crocheted familiar/);
    press('Add one', 3);
    expect(quantity()).toBe('2');
    press('Remove one', 3);
    expect(quantity()).toBe('1');
  });

  it('features a chosen row: resets the quantity, scrolls up and focuses its name', async () => {
    renderPage();
    await findFeatured('Moon mug');
    press('Add one');

    press(/Crocheted familiar/);

    expect(screen.getByRole('heading', { level: 2, name: 'Crocheted familiar' })).toHaveFocus();
    expect(quantity()).toBe('1');
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(screen.getByRole('button', { name: /Moon mug/ })).toBeInTheDocument();
  });

  it('jumps instead of scrolling smoothly when reduced motion is on', async () => {
    reduceMotion = true;
    renderPage();
    await findFeatured('Moon mug');
    press(/Crocheted familiar/);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('shows a sold-out product with no stepper and no Pay button', async () => {
    renderPage();
    await findFeatured('Moon mug');

    press(/Star chart tote/);

    const featured = screen.getByRole('article');
    expect(within(featured).getByText('Sold out')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Quantity' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay with credit card' })).not.toBeInTheDocument();
  });

  it('dispatches checkout/started with the featured product and quantity', async () => {
    const store = renderPage();
    await findFeatured('Moon mug');
    press('Add one', 2);

    press('Pay with credit card');

    expect(store.getState().checkout.intent).toEqual({ productId: 'mug', quantity: 3 });
  });

  it('starts the quantity at 1 when a refetch features another product', async () => {
    const store = renderPage();
    await findFeatured('Moon mug');
    press('Add one', 4);
    expect(quantity()).toBe('5');

    // The mug sells out, so the fallback becomes the familiar, which has 2 left.
    const mugSoldOut = products.map((p) => (p.id === 'mug' ? { ...p, stock: 0 } : p));
    fetchMock.mockImplementation(async () => json(mugSoldOut));
    await act(() =>
      store.dispatch(catalogApi.endpoints.getProducts.initiate(undefined, { forceRefetch: true })),
    );
    await findFeatured('Crocheted familiar');

    expect(quantity()).toBe('1');
    press('Pay with credit card');
    expect(store.getState().checkout.intent).toEqual({ productId: 'cat', quantity: 1 });
  });

  it('shows the error state, and Try again loads the catalog', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      "We couldn't load the shop. Check your connection and try again.",
    );

    press('Try again');
    await findFeatured('Moon mug');
  });

  it('shows the empty state when the catalog has no products', async () => {
    fetchMock.mockImplementation(async () => json([]));
    renderPage();
    expect(
      await screen.findByText('The workshop is empty right now. New pieces are on the loom.'),
    ).toBeInTheDocument();
  });
});
