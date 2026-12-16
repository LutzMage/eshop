import styles from './Hoop.module.css';

type HoopProps = { size: 'featured' | 'row' };

/** The embroidery hoop that frames a product. Empty until Phase 6 puts the photo inside. */
export function Hoop({ size }: HoopProps) {
  return (
    <div className={`${styles.hoop} ${styles[size]}`} aria-hidden="true">
      <div className={styles.photo} />
    </div>
  );
}
