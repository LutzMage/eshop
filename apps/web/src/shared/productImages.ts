// The only module that touches `import.meta`; Jest replaces it with test/productImages.cjs.
import { bySlug } from './bySlug';

/** A `<picture>`: one srcset per format, and the largest image of the last format as fallback. */
export type Picture = {
  sources: Record<string, string>;
  img: { src: string; w: number; h: number };
};

export type HoopSize = 'featured' | 'summary' | 'status' | 'row';

// Each photo at 1x and 2x of the size it shows at, as AVIF with WebP as fallback.
const featured = import.meta.glob<Picture>('../assets/products/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
  query: { w: '236;472', format: 'avif;webp', as: 'picture' },
});
const row = import.meta.glob<Picture>('../assets/products/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
  query: { w: '76;152', format: 'avif;webp', as: 'picture' },
});

// The summary and status hoops (116 and 90px photos) use the featured sizes: 236px covers them at 2x.
const featuredPictures = bySlug(featured);
const pictures = {
  featured: featuredPictures,
  summary: featuredPictures,
  status: featuredPictures,
  row: bySlug(row),
};

export const productPicture = (slug: string, size: HoopSize): Picture | undefined =>
  pictures[size].get(slug);
