import { BRAND_NAMES, type CardBrand } from './card';

type BrandLogoProps = {
  brand: CardBrand;
  className?: string;
  /** Hide it from screen readers when the brand name is already written next to it. */
  decorative?: boolean;
};

// The design skill's one exception to stitched icons: the brands' own marks and colors.
export function BrandLogo({ brand, className, decorative = false }: BrandLogoProps) {
  const a11y = decorative
    ? { 'aria-hidden': true }
    : { role: 'img', 'aria-label': BRAND_NAMES[brand] };
  return (
    <svg className={className} viewBox="0 0 44 16" width="44" height="16" {...a11y}>
      {brand === 'VISA' ? (
        <text
          x="22"
          y="13.5"
          textAnchor="middle"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="16"
          fontStyle="italic"
          fontWeight="900"
          fill="#1A1F71"
          letterSpacing="0.5"
        >
          VISA
        </text>
      ) : (
        <>
          <circle cx="17" cy="8" r="7.5" fill="#EB001B" />
          <circle cx="27" cy="8" r="7.5" fill="#F79E1B" />
          <path d="M22 2.41A7.5 7.5 0 0 1 22 13.59A7.5 7.5 0 0 1 22 2.41Z" fill="#FF5F00" />
        </>
      )}
    </svg>
  );
}
