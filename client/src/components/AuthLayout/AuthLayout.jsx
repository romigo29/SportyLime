import equipmentImage from "../../assets/welcome-fitness-equipment.png";
import { BrandLogo } from "../BrandLogo/BrandLogo.jsx";
import styles from "./AuthLayout.module.css";

export function AuthLayout({ children, compact = false }) {
  return (
    <main className={`${styles.page} ${compact ? "" : styles.credentials}`}>
      <section className={styles.visual} aria-label="SportyLime">
        <BrandLogo />
        <div className={styles.message}>
          <p>Планируй. Тренируйся.</p>
          <strong>Развивайся.</strong>
          <span>Все инструменты для уверенного движения к своей цели.</span>
        </div>
        {compact && <img src={equipmentImage} alt="" aria-hidden="true" />}
      </section>

      <section className={`${styles.formSide} ${compact ? styles.compact : ""}`}>
        <div className={styles.mobileLogo}><BrandLogo /></div>
        <div className={styles.formContainer}>{children}</div>
      </section>
    </main>
  );
}
