export interface Product {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  /** Integer COP cents: 4_800_000 is $ 48.000. */
  readonly priceInCents: number;
  readonly currency: 'COP';
  readonly stock: number;
}

export interface ProductStock {
  readonly productId: string;
  readonly available: number;
}
