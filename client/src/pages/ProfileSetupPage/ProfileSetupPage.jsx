import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthLayout } from "../../components/AuthLayout/AuthLayout.jsx";
import { useAuth } from "../../features/auth/AuthContext.jsx";
import { optionalNumber } from "../../features/training/values.js";
import { profileDefaults, ProfileLimits, ProfilePreferences } from "../../features/training/fields.jsx";
import styles from "./ProfileSetupPage.module.css";

export function ProfileSetupPage() {
  const navigate = useNavigate();
  const { completeProfile, onboardingUser } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(profileDefaults);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  function select(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function finish(event) {
    event.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      await completeProfile({ ...form, heightCm: optionalNumber(form.heightCm), weightKg: optionalNumber(form.weightKg) });
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout compact>
      <header className={styles.header}>
        <div>
          <span className={styles.kicker}>Первоначальная настройка</span>
          <h1>{step === 1 ? `Расскажите о себе${onboardingUser?.firstName ? `, ${onboardingUser.firstName}` : ""}` : "Дополнительные параметры"}</h1>
          <p>{step === 1 ? "Эта информация поможет настроить приложение под ваши цели." : "Выберите удобный ритм тренировок. Позже параметры можно изменить в профиле."}</p>
        </div>
        <div className={styles.progress} aria-label={`Шаг ${step} из 2`}>
          <span>Шаг {step} из 2</span>
          <div><i className={styles.active} /><i className={step === 2 ? styles.active : ""} /></div>
        </div>
      </header>

      <form className={styles.form} onSubmit={finish}>
        {step === 1 ? (
          <>
            <ProfilePreferences value={form} change={select} />
            <div className={styles.actions}><button className={styles.primary} type="submit">Продолжить →</button></div>
          </>
        ) : (
          <>
            <ProfileLimits value={form} change={select} onboarding />
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.actions}>
              <button className={styles.secondary} type="button" onClick={() => setStep(1)}>Назад</button>
              <button className={styles.primary} type="submit" disabled={isSubmitting}>{isSubmitting ? "Сохраняем…" : "Завершить настройку"}</button>
            </div>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
