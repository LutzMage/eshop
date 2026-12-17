const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Formats integer COP cents for display: 4_800_000 → "$ 48.000". */
export const formatCop = (cents: number): string => cop.format(cents / 100);
