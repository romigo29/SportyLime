import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../components/AuthLayout/AuthLayout.jsx";
import { FormField } from "../../components/FormField/FormField.jsx";
import { useAuth } from "../../features/auth/AuthContext.jsx";
import styles from "../../styles/AuthForm.module.css";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "", rememberMe: true });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  function change(event) {
    const { checked, name, type, value } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      const result = await login({ email: form.email, password: form.password }, form.rememberMe);
      if (result.onboardingRequired) {
        navigate("/setup-profile");
        return;
      }
      navigate(location.state?.from?.pathname ?? "/dashboard", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const eyeButton = (
    <button className={styles.passwordToggle} type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>
      <svg viewBox="0 0 24 24">{showPassword ? <><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.2A10.9 10.9 0 0 1 12 5c6 0 9 7 9 7a16 16 0 0 1-2.1 3.1M6.5 6.5C4.2 8.1 3 12 3 12s3 7 9 7a9.9 9.9 0 0 0 3.2-.5" /></> : <><path d="M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7Z" /><circle cx="12" cy="12" r="2.5" /></>}</svg>
    </button>
  );

  return (
    <AuthLayout>
      <h1 className={styles.heading}>Вход в аккаунт</h1>
      <p className={styles.subtitle}>Войдите, чтобы продолжить тренировки</p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <FormField id="loginEmail" name="email" type="email" icon="email" label="Email" placeholder="name@example.com" autoComplete="email" value={form.email} onChange={change} required />
        <FormField id="loginPassword" name="password" type={showPassword ? "text" : "password"} icon="lock" label="Пароль" placeholder="Введите пароль" autoComplete="current-password" value={form.password} onChange={change} suffix={eyeButton} required />
        <div className={styles.options}>
          <label className={styles.checkbox}><input name="rememberMe" type="checkbox" checked={form.rememberMe} onChange={change} />Запомнить меня</label>
          <a className={styles.textLink} href="mailto:support@sportylime.local">Забыли пароль?</a>
        </div>
        {error && <p className={styles.formError} role="alert">{error}</p>}
        <button className={styles.submit} type="submit" disabled={isSubmitting}>{isSubmitting ? "Входим…" : "Войти"}</button>
      </form>
      <p className={styles.switch}>Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></p>
    </AuthLayout>
  );
}
