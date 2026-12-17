import { render, screen } from '@testing-library/react';
import type { Product } from './catalogApi';
import { ProductList } from './ProductList';

const product: Product = {
  id: 'cat',
  slug: 'crocheted-familiar',
  name: 'Crocheted familiar',
  description: 'A palm-sized cat.',
  priceInCents: 6_500_000,
  currency: 'COP',
  stock: 2,
};

it('labels each list with its own heading when two are on the page', () => {
  render(
    <>
      <ProductList products={[product]} onSelect={() => {}} />
      <ProductList products={[product]} onSelect={() => {}} />
    </>,
  );

  for (const section of screen.getAllByRole('region')) {
    const label = document.getElementById(section.getAttribute('aria-labelledby') ?? '');
    expect(section).toContainElement(label);
  }
});

it('shows nothing when there are no other products', () => {
  const { container } = render(<ProductList products={[]} onSelect={() => {}} />);
  expect(container).toBeEmptyDOMElement();
});
