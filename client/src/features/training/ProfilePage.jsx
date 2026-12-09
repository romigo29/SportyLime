import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { demographicFormValues, demographicPayload, latestBirthDate, sexOptions } from "../auth/demographics.js";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { optionalNumber } from "./values.js";
import { profileDefaults } from "./fields.jsx";
import { InteractiveProfilePreferences, InteractiveProfileRhythm, matchingProfileExercises, ProfileExerciseChoices,
  ProfileMeasurements } from "./InteractiveProfileFields.jsx";
import { MusclePicker } from "./MusclePicker.jsx";
import { Button, Card, ErrorMessage, Field, Options, PageHeader, QueryState } from "./ui.jsx";

function ProfileForm({ data }) {
  const catalog = useQuery("/catalog");
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { user, profile, weightKg } = data;
  const [form, setForm] = useState({ ...profileDefaults, ...profile, weightKg,
    firstName: user.firstName, lastName: user.lastName, email: user.email, ...demographicFormValues(user) });
  const [lastSavedWeight, setLastSavedWeight] = useState(weightKg ?? null);
  const [latestMeasurements, setLatestMeasurements] = useState(data.bodyMeasurements ?? {});
  const [measurementDraft, setMeasurementDraft] = useState({ edits: {}, manualRight: {} });
  const [chosen, setChosen] = useState([]);
  const [saved, setSaved] = useState(false);
  const action = useAction();
  const muscles = form.targetMuscleGroupIds ?? [];
  const exercises = matchingProfileExercises(catalog.data, muscles);
  const selectedExercises = chosen.filter((id) => exercises.some((exercise) => exercise.id === id));
  function change(key, value) {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  }
  function changeMeasurement(key, value, rightKey) {
    setSaved(false);
    setMeasurementDraft(({ edits, manualRight }) => {
      const next = { ...edits, [key]: value };
      if (rightKey && !manualRight[rightKey] &&
          (latestMeasurements[rightKey] == null || latestMeasurements[rightKey] === latestMeasurements[key])) {
        next[rightKey] = value;
      }
      return { edits: next, manualRight: key.endsWith("Right") ? { ...manualRight, [key]: true } : manualRight };
    });
  }
  function submit(event) {
    event.preventDefault();
    const openDraft = event.nativeEvent.submitter?.value === "draft" && selectedExercises.length > 0;
    const enteredWeight = optionalNumber(form.weightKg);
    const bodyMeasurements = Object.fromEntries(Object.entries(measurementDraft.edits)
      .filter(([, value]) => value !== "").map(([key, value]) => [key, Number(value)]));
    action.run(async () => {
      const { user: updated, weightKg: savedWeight, bodyMeasurements: savedMeasurements } = await trainingRequest("/profile", {
        method: "PUT", body: { ...form, ...demographicPayload(form), heightCm: optionalNumber(form.heightCm),
          weightKg: enteredWeight === lastSavedWeight ? undefined : enteredWeight, bodyMeasurements }
      });
      setUser(updated);
      setLastSavedWeight(savedWeight ?? null);
      setLatestMeasurements(savedMeasurements);
      setMeasurementDraft((current) => ({ ...current, edits: {} }));
      setForm((current) => current.weightKg === form.weightKg ? { ...current, weightKg: savedWeight } : current);
      setSaved(true);
      if (openDraft) {
        const params = new URLSearchParams(selectedExercises.map((id) => ["exercise", id]));
        navigate(`/dashboard/workouts/new?${params}`);
      }
    });
  }
  return <Card>
    <form className="sl-form" onSubmit={submit}>
      <h2>Личные данные</h2>
      <div className="sl-fields">
        <Field label="Имя" required maxLength={100} value={form.firstName} onChange={(event) => change("firstName", event.target.value)} />
        <Field label="Фамилия" maxLength={100} value={form.lastName} onChange={(event) => change("lastName", event.target.value)} />
        <Field label="Email" type="email" required value={form.email} onChange={(event) => change("email", event.target.value)} />
        <Field label="Пол"><Options options={sexOptions} value={form.sex} onChange={(event) => change("sex", event.target.value)} /></Field>
        <Field label="Дата рождения" type="date" autoComplete="bday" min="0001-01-01" max={latestBirthDate()}
          value={form.birthDate} onChange={(event) => change("birthDate", event.target.value)} />
      </div>
      <hr className="sl-divider" />
      <h2>Параметры тренировок</h2>
      <InteractiveProfilePreferences value={form} change={change} />
      <h2>Ритм тренировок</h2>
      <InteractiveProfileRhythm value={form} change={change} />
      <h2>Замеры</h2>
      <ProfileMeasurements value={form} change={change} latest={latestMeasurements} edits={measurementDraft.edits}
        changeMeasurement={changeMeasurement} disabled={action.busy} />
      <p className="sl-muted">При сохранении профиля новые замеры добавляются в историю прогресса.</p>
      <QueryState query={catalog} />
      {catalog.data && <MusclePicker groups={catalog.data.muscleGroups} selected={muscles} onChange={(ids) => {
        change("targetMuscleGroupIds", ids);
        const matches = matchingProfileExercises(catalog.data, ids);
        setChosen((previous) => previous.filter((id) => matches.some((exercise) => exercise.id === id)));
      }} />}
      {catalog.data && muscles.length > 0 && <ProfileExerciseChoices exercises={exercises} chosen={selectedExercises}
        onChange={setChosen} disabled={action.busy} />}
      <ErrorMessage message={action.error} />
      <div className="sl-row sl-between">
        <div className="sl-row">
          <Button type="submit" disabled={action.busy}>Сохранить профиль</Button>
          {selectedExercises.length > 0 && <Button type="submit" value="draft" variant="secondary"
            disabled={action.busy}>Сохранить и открыть черновик тренировки</Button>}
        </div>
        {saved && <span role="status">Профиль сохранён</span>}
      </div>
    </form>
  </Card>;
}

export function ProfilePage() {
  const query = useQuery("/profile");
  return <div className="sl-stack">
    <PageHeader title="Профиль" />
    <QueryState query={query} />
    {query.data && <ProfileForm data={query.data} />}
  </div>;
}
