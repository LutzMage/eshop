import { type HoopSize, productPicture } from '../../shared/productImages';
import styles from './Hoop.module.css';

type HoopProps = {
  size: HoopSize;
  /** The product's slug, which names its photo. Without one (or without a photo) the hoop is empty. */
  slug?: string;
  /** Empty for decorative photos, e.g. inside a list row that already names the product. */
  alt?: string;
};

/** Width the photo shows at inside the hoop (hoop minus its ring), for `sizes`. */
const SHOWN_WIDTH: Record<HoopSize, string> = {
  featured: '214px',
  summary: '116px',
  status: '90px',
  row: '64px',
};

/** The embroidery hoop that frames a product photo. */
export function Hoop({ size, slug, alt = '' }: HoopProps) {
  const picture = slug ? productPicture(slug, size) : undefined;

  return (
    <div className={`${styles.hoop} ${styles[size]}`} aria-hidden={picture ? undefined : true}>
      <div className={styles.photo}>
        {picture && (
          <picture>
            {Object.entries(picture.sources).map(([format, srcSet]) => (
              <source
                key={format}
                type={`image/${format}`}
                srcSet={srcSet}
                sizes={SHOWN_WIDTH[size]}
              />
            ))}
            <img
              src={picture.img.src}
              width={picture.img.w}
              height={picture.img.h}
              alt={alt}
              decoding="async"
              // The featured photo is the page's main image; list photos wait until scrolled to.
              {...(size === 'featured' ? { fetchPriority: 'high' } : { loading: 'lazy' })}
            />
          </picture>
        )}
      </div>
    </div>
  );
}
