import { useState } from "react";
import { ErrorMessage } from "../../components/Modal.jsx";
import { Link, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../components/AuthLayout/AuthLayout.jsx";
import { FormField } from "../../components/FormField/FormField.jsx";
import { useAuth } from "../../features/auth/AuthContext.jsx";
import { demographicFormValues, demographicPayload, latestBirthDate, sexOptions } from "../../features/auth/demographics.js";
import styles from "../../styles/AuthForm.module.css";

function EyeIcon({ visible }) {
  return visible ? (
    <svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.2A10.9 10.9 0 0 1 12 5c6 0 9 7 9 7a16 16 0 0 1-2.1 3.1M6.5 6.5C4.2 8.1 3 12 3 12s3 7 9 7a9.9 9.9 0 0 0 3.2-.5" /></svg>
  ) : (
    <svg viewBox="0 0 24 24"><path d="M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7Z" /><circle cx="12" cy="12" r="2.5" /></svg>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({ firstName: "", email: "", password: "", confirmPassword: "", ...demographicFormValues() });
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (form.password !== form.confirmPassword) {
      setError("Пароли не совпадают");
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      await register({ firstName: form.firstName, email: form.email, password: form.password, ...demographicPayload(form) });
      navigate("/setup-profile");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const passwordButton = (label) => (
    <button className={styles.passwordToggle} type="button" onClick={() => setVisiblePassword((value) => !value)} aria-label={label}>
      <EyeIcon visible={visiblePassword} />
    </button>
  );

  return (
    <AuthLayout>
      <h1 className={styles.heading}>Регистрация</h1>
      <form className={styles.form} onSubmit={submit} noValidate>
        <FormField id="firstName" name="firstName" icon="user" label="Имя" placeholder="Алексей" autoComplete="given-name" value={form.firstName} onChange={change} required />
        <FormField id="registerEmail" name="email" type="email" icon="email" label="Email" placeholder="name@example.com" autoComplete="email" value={form.email} onChange={change} required />
        <div className={styles.demographics}>
          <FormField id="registerSex" name="sex" icon="user" label="Пол" value={form.sex} onChange={change}>
            {Object.entries(sexOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </FormField>
          <FormField id="registerBirthDate" name="birthDate" type="date" icon="clock" label="Дата рождения"
            autoComplete="bday" min="0001-01-01" max={latestBirthDate()} value={form.birthDate} onChange={change} />
        </div>
        <FormField id="registerPassword" name="password" type={visiblePassword ? "text" : "password"} icon="lock" label="Пароль" placeholder="Не менее 8 символов" autoComplete="new-password" value={form.password} onChange={change} suffix={passwordButton(visiblePassword ? "Скрыть пароль" : "Показать пароль")} required />
        <FormField id="confirmPassword" name="confirmPassword" type={visiblePassword ? "text" : "password"} icon="lock" label="Подтвердите пароль" placeholder="Повторите пароль" autoComplete="new-password" value={form.confirmPassword} onChange={change} suffix={passwordButton(visiblePassword ? "Скрыть пароль" : "Показать пароль")} required />
        <ErrorMessage message={error} />
        <button className={styles.submit} type="submit" disabled={isSubmitting}>{isSubmitting ? "Создаём аккаунт…" : "Зарегистрироваться"}</button>
      </form>
      <p className={styles.switch}>Уже есть аккаунт? <Link to="/login">Войти</Link></p>
    </AuthLayout>
  );
}
