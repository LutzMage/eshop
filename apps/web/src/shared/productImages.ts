// The only module that touches `import.meta`; Jest replaces it with test/productImages.cjs.

/** A `<picture>`: one srcset per format, and the largest image of the last format as fallback. */
export type Picture = {
  sources: Record<string, string>;
  img: { src: string; w: number; h: number };
};

export type HoopSize = 'featured' | 'row';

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

/** File name without folder or extension: `../assets/products/moon-mug.jpg` → `moon-mug`. */
const bySlug = (pictures: Record<string, Picture>) =>
  new Map(Object.entries(pictures).map(([path, p]) => [path.replace(/^.*\/|\.\w+$/g, ''), p]));

const pictures = { featured: bySlug(featured), row: bySlug(row) };

export const productPicture = (slug: string, size: HoopSize): Picture | undefined =>
  pictures[size].get(slug);
