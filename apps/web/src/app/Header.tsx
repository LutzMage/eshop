import { SHOP_NAME, SHOP_TAGLINE } from '../shared/config';
import styles from './Header.module.css';

export function Header() {
  return (
    <header className={styles.header}>
      <h1 className={styles.name}>{SHOP_NAME}</h1>
      <p className={styles.tagline}>{SHOP_TAGLINE}</p>
    </header>
  );
}
