import type { Product } from '../../domain/product.js';

// The shop's real catalog. Ids are fixed so they survive restarts; slugs also name each product's
// photo in apps/web. Stock covers the states the UI shows: normal (3+), low (1–2) and sold out (0).
export const PRODUCT_SEED: readonly Product[] = [
  {
    id: '1b5abcae-afb2-4198-9ffd-57a3410b2338',
    slug: 'jimin-bts',
    name: 'Jimin BTS',
    description: 'Amigurumi Jimin 13 CM. Hecho con hilo de algodón',
    priceInCents: 13_000_000,
    currency: 'COP',
    stock: 3,
  },
  {
    id: '825d58e5-e390-421c-9dc9-35c3999bcc8c',
    slug: 'chenille-bunny',
    name: 'Chenille Bunny',
    description: 'Llavero de conejito en Chenille',
    priceInCents: 4_000_000,
    currency: 'COP',
    stock: 6,
  },
  {
    id: '86cf717f-1fbc-48dd-bc1c-337b816f500a',
    slug: 'cotton-bunny',
    name: 'Cotton Bunny',
    description: 'Amigurumi conejito 12 cm de alto',
    priceInCents: 5_000_000,
    currency: 'COP',
    stock: 4,
  },
  {
    id: '445f60e9-3394-4e1a-a052-e4391173655e',
    slug: 'kurama',
    name: 'Kurama',
    description: 'Amigurumi Kurama 15 CM, algodón',
    priceInCents: 16_000_000,
    currency: 'COP',
    stock: 2,
  },
  {
    id: '78222544-2997-4c07-94a5-7be49d61e0b3',
    slug: 'triceratops-chenille',
    name: 'Triceratops Chenille',
    description: 'Dinosaurio en Chenille 37 CM de alto',
    priceInCents: 22_000_000,
    currency: 'COP',
    stock: 1,
  },
  {
    id: '8019efc5-722c-48da-9eb0-2757add40545',
    slug: 'silly-twins',
    name: 'Silly Twins',
    description: 'Llaveros de gatito tejidos',
    priceInCents: 2_000_000,
    currency: 'COP',
    stock: 0,
  },
];
