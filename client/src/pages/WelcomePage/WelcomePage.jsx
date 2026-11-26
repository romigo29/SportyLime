import equipmentImage from "../../assets/welcome-fitness-equipment.png";
import { ActionLink } from "../../components/ActionLink/ActionLink.jsx";
import { BrandLogo } from "../../components/BrandLogo/BrandLogo.jsx";
import styles from "./WelcomePage.module.css";

export function WelcomePage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="welcome-title">
        <div className={styles.glow} aria-hidden="true" />
        <div className={styles.content}>
          <BrandLogo />

          <div className={styles.copy}>
            <h1 id="welcome-title">
              Планируй.
              <br />
              Тренируйся.
              <br />
              <span>Развивайся.</span>
            </h1>
            <p>
              Удобный сервис для планирования тренировок, достижения целей и
              отслеживания прогресса.
            </p>
          </div>

          <div className={styles.actions} aria-label="Действия с аккаунтом">
            <ActionLink to="/register" icon="register">
              Регистрация
            </ActionLink>
            <ActionLink to="/login" icon="login" variant="secondary">
              Войти
            </ActionLink>
          </div>
        </div>

        <img
          className={styles.equipment}
          src={equipmentImage}
          alt="Спортивная бутылка, гантель и свернутое полотенце"
        />
      </section>
    </main>
  );
}

