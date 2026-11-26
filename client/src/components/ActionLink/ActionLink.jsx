import { Link } from "react-router-dom";
import styles from "./ActionLink.module.css";

const icons = {
  register: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
    </svg>
  ),
  login: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 17 15 12 10 7M15 12H3" />
      <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
    </svg>
  )
};

// Account actions share one accessible link contract and differ only by intent and style.
export function ActionLink({ children, icon, to, variant = "primary" }) {
  return (
    <Link className={`${styles.link} ${styles[variant]}`} to={to}>
      <span className={styles.icon}>{icons[icon]}</span>
      <span>{children}</span>
    </Link>
  );
}

