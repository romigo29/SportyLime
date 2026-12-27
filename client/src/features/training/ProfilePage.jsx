import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { demographicFormValues, demographicPayload, latestBirthDate, sexOptions } from "../auth/demographics.js";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { optionalNumber } from "./values.js";
import { profileDefaults } from "./fields.jsx";
import { InteractiveProfilePreferences, InteractiveProfileRhythm, ProfileMeasurements } from "./InteractiveProfileFields.jsx";
import { MusclePicker } from "./MusclePicker.jsx";
import { Button, Card, ErrorMessage, Field, Options, PageHeader, QueryState } from "./ui.jsx";

function ProfileForm({ data }) {
  const catalog = useQuery("/catalog");
  const { setUser } = useAuth();
  const { user, profile, weightKg } = data;
  const [form, setForm] = useState({ ...profileDefaults, ...profile,
    firstName: user.firstName, lastName: user.lastName, email: user.email, ...demographicFormValues(user) });
  const [saved, setSaved] = useState(false);
  const action = useAction();
  const muscles = form.targetMuscleGroupIds ?? [];
  function change(key, value) {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  }
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      const { user: updated } = await trainingRequest("/profile", {
        method: "PUT", body: { ...form, ...demographicPayload(form), heightCm: optionalNumber(form.heightCm) }
      });
      setUser(updated);
      setSaved(true);
    });
  }
  return <Card>
    <form className="sl-form" onSubmit={submit}>
      <h2>Личные данные</h2>
      <div className="sl-fields sl-profile-personal-fields">
        <Field label="Имя" required maxLength={100} value={form.firstName} onChange={(event) => change("firstName", event.target.value)} />
        <Field label="Фамилия" maxLength={100} value={form.lastName} onChange={(event) => change("lastName", event.target.value)} />
        <Field label="Email" type="email" required value={form.email} onChange={(event) => change("email", event.target.value)} />
        <Field label="Пол"><Options options={sexOptions} value={form.sex} onChange={(event) => change("sex", event.target.value)} /></Field>
        <Field label="Дата рождения" type="date" autoComplete="bday" min="0001-01-01" max={latestBirthDate()}
          value={form.birthDate} onChange={(event) => change("birthDate", event.target.value)} />
      </div>
      <hr className="sl-divider" />
      <h2>Параметры тренировок</h2>
      <InteractiveProfilePreferences value={form} change={change} showTrainingTypes />
      <h2>Ритм тренировок</h2>
      <InteractiveProfileRhythm value={form} change={change} />
      <h2>Рост и вес</h2>
      <ProfileMeasurements value={{ ...form, weightKg }} change={change} weightReadOnly />
      <div><Button to="/dashboard/progress" variant="secondary">Перейти к замерам</Button></div>
      <QueryState query={catalog} />
      {catalog.data && <MusclePicker groups={catalog.data.muscleGroups} selected={muscles}
        onChange={(ids) => change("targetMuscleGroupIds", ids)} />}
      <ErrorMessage message={action.error} />
      <div className="sl-row sl-between">
        <Button type="submit" disabled={action.busy}>Сохранить профиль</Button>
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
