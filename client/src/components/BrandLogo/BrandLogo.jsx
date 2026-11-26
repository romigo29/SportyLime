import styles from "./BrandLogo.module.css";

export function BrandLogo() {
  return (
    <div className={styles.logo} aria-label="SportyLime">
      <span className={styles.mark} aria-hidden="true">
        <svg viewBox="0 0 32 32" role="img">
          <path d="M18.9 2.5 7.2 16.8h7.1l-1.2 12.7 11.7-15.3h-7.1l1.2-11.7Z" />
        </svg>
      </span>
      <span className={styles.wordmark}>
        Sporty<span>Lime</span>
      </span>
    </div>
  );
}

