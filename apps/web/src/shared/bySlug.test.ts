import { readdirSync } from 'node:fs';
import { bySlug } from './bySlug';

describe('bySlug', () => {
  it('keys each file by its name without folder or extension', () => {
    expect(bySlug({ '../assets/products/kurama.jpg': 1 })).toEqual(new Map([['kurama', 1]]));
  });

  it('rejects two files with the same name instead of keeping one', () => {
    expect(() => bySlug({ 'a/kurama.jpg': 1, 'a/kurama.png': 2 })).toThrow('kurama');
  });

  // The app loads every photo at startup, so a duplicate would break the page: catch it here.
  it('accepts the shop photos', () => {
    const photos = readdirSync('src/assets/products').filter((f) => /\.(jpe?g|png|webp)$/.test(f));
    expect(() => bySlug(Object.fromEntries(photos.map((f) => [f, f])))).not.toThrow();
  });
});
