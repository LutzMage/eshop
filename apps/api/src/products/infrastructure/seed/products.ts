import type { Product } from '../../domain/product.js';

// Placeholder catalog until the real items and photos arrive (spec 004). Ids are fixed so they
// survive restarts; slugs also name each product's image. Stock covers every state the UI shows:
// plenty (12+), normal, low (2) and sold out (0).
export const PRODUCT_SEED: readonly Product[] = [
  {
    id: 'e3bcfdaa-8a5e-4392-940b-37617202a881',
    slug: 'moon-mug',
    name: 'Moon mug',
    description: 'Thrown by hand and glazed under a full moon. Holds 350 ml of tea, or of courage.',
    priceInCents: 4_800_000,
    currency: 'COP',
    stock: 7,
  },
  {
    id: 'e7789512-92f4-4b4d-80aa-7d228be574ef',
    slug: 'wishing-candle',
    name: 'Wishing candle',
    description:
      'Beeswax poured with dried lavender. Burns for 40 hours, about one wish per evening.',
    priceInCents: 3_200_000,
    currency: 'COP',
    stock: 12,
  },
  {
    id: '9f0c79df-0027-49a1-a2b7-a446d9950bb3',
    slug: 'crocheted-familiar',
    name: 'Crocheted familiar',
    description:
      'A palm-sized cat in cotton yarn. Keeps your desk company and never knocks anything off it.',
    priceInCents: 6_500_000,
    currency: 'COP',
    stock: 2,
  },
  {
    id: 'b38707ac-f136-4fb6-890f-b8c9d94a783c',
    slug: 'star-chart-tote',
    name: 'Star chart tote',
    description:
      'Canvas tote with the winter sky stitched in silver thread. Fits a laptop and three spellbooks.',
    priceInCents: 5_800_000,
    currency: 'COP',
    stock: 0,
  },
  {
    id: 'b879c99a-6393-447a-96ce-ea5aeca65686',
    slug: 'wandering-scarf',
    name: 'Wandering scarf',
    description:
      'Hand-knitted in merino, two meters long. Warm enough for any walk, including the long way home.',
    priceInCents: 8_900_000,
    currency: 'COP',
    stock: 15,
  },
  {
    id: 'd41dd4e2-38f8-4fa5-a061-d09999ecf856',
    slug: 'potion-soap-trio',
    name: 'Potion soap trio',
    description:
      'Three cold-process soaps: rosemary, oat and honey, and charcoal. Bottle-shaped, gently bubbly.',
    priceInCents: 2_700_000,
    currency: 'COP',
    stock: 5,
  },
];
