import { render, screen } from '@testing-library/react';
import type { Picture } from '../../shared/productImages';
import { Hoop } from './Hoop';

const picture: Picture = {
  sources: {
    avif: 'mug-236.avif 236w, mug-472.avif 472w',
    webp: 'mug-236.webp 236w, mug-472.webp 472w',
  },
  img: { src: 'mug-472.webp', w: 472, h: 472 },
};

jest.mock('../../shared/productImages', () => ({
  productPicture: (slug: string) => (slug === 'moon-mug' ? picture : undefined),
}));

describe('Hoop', () => {
  it('shows the featured photo as AVIF and WebP, sized, decoded async and fetched first', () => {
    const { container } = render(<Hoop size="featured" slug="moon-mug" alt="Moon mug" />);

    const img = screen.getByRole('img', { name: 'Moon mug' });
    expect(img).toHaveAttribute('src', 'mug-472.webp');
    expect(img).toHaveAttribute('width', '472');
    expect(img).toHaveAttribute('height', '472');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).not.toHaveAttribute('loading');

    const sources = [...container.querySelectorAll('source')];
    expect(sources.map((s) => [s.type, s.srcset, s.sizes])).toEqual([
      ['image/avif', picture.sources.avif, '214px'],
      ['image/webp', picture.sources.webp, '214px'],
    ]);
  });

  it('loads list photos lazily, as decoration', () => {
    const { container } = render(<Hoop size="row" slug="moon-mug" />);
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('alt', '');
    expect(img).not.toHaveAttribute('fetchpriority');
    expect(container.querySelector('source')).toHaveAttribute('sizes', '64px');
  });

  it('shows an empty, hidden hoop when the product has no photo or no slug', () => {
    const { container, rerender } = render(<Hoop size="featured" slug="no-photo-yet" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');

    rerender(<Hoop size="featured" />);
    expect(container.querySelector('img')).toBeNull();
  });
});
