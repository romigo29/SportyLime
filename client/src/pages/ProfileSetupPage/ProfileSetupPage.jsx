import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AuthLayout } from "../../components/AuthLayout/AuthLayout.jsx";
import { onboardingRequest, useAuth } from "../../features/auth/AuthContext.jsx";
import { useQuery } from "../../features/training/api.js";
import { MusclePicker } from "../../features/training/MusclePicker.jsx";
import { ErrorMessage, QueryState } from "../../features/training/ui.jsx";
import { optionalNumber } from "../../features/training/values.js";
import { profileDefaults } from "../../features/training/fields.jsx";
import { InteractiveProfilePreferences, InteractiveProfileRhythm, matchingProfileExercises, ProfileExerciseChoices,
  ProfileMeasurements } from "../../features/training/InteractiveProfileFields.jsx";
import styles from "./ProfileSetupPage.module.css";

const steps = [
  ["Расскажите о себе", "Эта информация поможет настроить приложение под ваши цели."],
  ["Дополнительные параметры", "Выберите удобный ритм тренировок. Позже параметры можно изменить в профиле."],
  ["Какие мышцы хотите тренировать?", "Выберите одну или несколько групп. Подходящие упражнения можно добавить в черновик тренировки."]
];

export function ProfileSetupPage() {
  const { completeProfile, onboardingUser } = useAuth();
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const step = state?.profileSetupStep ?? 1;
  const [form, setForm] = useState({ ...profileDefaults, heightCm: 170, weightKg: 60 });
  const [muscles, setMuscles] = useState([]);
  const [chosen, setChosen] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const catalog = useQuery(step === 3 ? "/auth/catalog" : null, onboardingRequest);
  const exercises = matchingProfileExercises(catalog.data, muscles);
  const selectedExercises = chosen.filter((id) => exercises.some((exercise) => exercise.id === id));

  function select(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function finish(event) {
    event.preventDefault();
    if (step < steps.length) {
      navigate(pathname, { state: { profileSetupStep: step + 1 } });
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const params = new URLSearchParams(selectedExercises.map((id) => ["exercise", id]));
      await completeProfile({ ...form, targetMuscleGroupIds: muscles,
        heightCm: optionalNumber(form.heightCm), weightKg: optionalNumber(form.weightKg) },
      selectedExercises.length ? `/dashboard/workouts/new?${params}` : "/dashboard");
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
          <h1>{steps[step - 1][0]}{step === 1 && onboardingUser?.firstName && `, ${onboardingUser.firstName}`}</h1>
          <p>{steps[step - 1][1]}</p>
        </div>
        <div className={styles.progress}>
          <span>Шаг {step} из {steps.length}</span>
          <div aria-hidden="true">{steps.map(([title], index) => <i key={title} className={index < step ? styles.active : ""} />)}</div>
        </div>
      </header>

      <form key={step} className={styles.form} onSubmit={finish}>
        {step === 1 ? (
          <>
            <InteractiveProfilePreferences value={form} change={select} />
            <div className={styles.actions}><button className={styles.primary} type="submit">Продолжить →</button></div>
          </>
        ) : step === 2 ? (
          <>
            <InteractiveProfileRhythm value={form} change={select} />
            <ProfileMeasurements value={form} change={select} />
            <div className={styles.actions}>
              <button className={styles.secondary} type="button" onClick={() => navigate(-1)}>Назад</button>
              <button className={styles.primary} type="submit">Продолжить →</button>
            </div>
          </>
        ) : (
          <>
            <QueryState query={catalog} />
            {catalog.data && <MusclePicker groups={catalog.data.muscleGroups} selected={muscles} onChange={(ids) => {
              setMuscles(ids);
              const matches = matchingProfileExercises(catalog.data, ids);
              setChosen((previous) => previous.filter((id) => matches.some((exercise) => exercise.id === id)));
            }} />}
            {muscles.length > 0 && <ProfileExerciseChoices exercises={exercises} chosen={selectedExercises}
              onChange={setChosen} disabled={isSubmitting} />}
            <ErrorMessage message={error} />
            <div className={styles.actions}>
              <button className={styles.secondary} type="button" disabled={isSubmitting} onClick={() => navigate(-1)}>Назад</button>
              <button className={styles.primary} type="submit" disabled={isSubmitting}>{isSubmitting ? "Сохраняем…" :
                selectedExercises.length ? "Перейти к тренировке" : "Завершить настройку"}</button>
            </div>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
