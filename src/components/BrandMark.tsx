import styles from './BrandMark.module.css';
import { BRAND_NAME } from '@/lib/brand';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={compact ? `${styles.mark} ${styles.compact}` : styles.mark}
      role="img"
      aria-label={BRAND_NAME}
    />
  );
}
