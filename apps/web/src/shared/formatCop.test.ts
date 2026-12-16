import { formatCop } from './formatCop';

// Intl puts a no-break space after the sign; compare with a plain one.
const shown = (cents: number) => formatCop(cents).replace(/\s/g, ' ');

describe('formatCop', () => {
  it('formats cents as whole pesos with dot thousands', () => {
    expect(shown(4_800_000)).toBe('$ 48.000');
    expect(shown(10_200_000)).toBe('$ 102.000');
  });

  it('shows no decimals', () => {
    expect(shown(150)).toBe('$ 2');
    expect(shown(0)).toBe('$ 0');
  });
});
