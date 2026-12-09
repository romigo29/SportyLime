import styles from "./FormField.module.css";

const icons = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  location: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>
};

export function FormField({ icon, id, label, error, suffix, children, ...inputProps }) {
  return (
    <label className={styles.field} htmlFor={id}>
      <span className={styles.label}>{label}</span>
      <span className={`${styles.control} ${error ? styles.invalid : ""}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{icons[icon]}</svg>
        {children
          ? <select id={id} aria-invalid={Boolean(error)} {...inputProps}>{children}</select>
          : <input id={id} aria-invalid={Boolean(error)} {...inputProps} />}
        {suffix}
      </span>
      {error && <span className={styles.error}>{error}</span>}
    </label>
  );
}
