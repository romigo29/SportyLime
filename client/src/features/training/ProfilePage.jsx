import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { optionalNumber } from "./values.js";
import { profileDefaults, ProfileLimits, ProfilePreferences } from "./fields.jsx";
import { MusclePicker } from "./MusclePicker.jsx";
import { Button, Card, ErrorMessage, Field, PageHeader, QueryState } from "./ui.jsx";

function ProfileForm({ data }) {
  const catalog = useQuery("/catalog");
  const { setUser } = useAuth();
  const { user, profile } = data;
  const [form, setForm] = useState({ ...profileDefaults, ...profile, firstName: user.firstName, lastName: user.lastName, email: user.email });
  const [saved, setSaved] = useState(false);
  const action = useAction();
  function change(key, value) {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  }
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      const { user: updated } = await trainingRequest("/profile", {
        method: "PUT", body: { ...form, heightCm: optionalNumber(form.heightCm) }
      });
      setUser(updated);
      setSaved(true);
    });
  }
  return <Card>
    <form className="sl-form" onSubmit={submit}>
      <h2>Личные данные</h2>
      <div className="sl-fields">
        <Field label="Имя" required maxLength={100} value={form.firstName} onChange={(event) => change("firstName", event.target.value)} />
        <Field label="Фамилия" maxLength={100} value={form.lastName} onChange={(event) => change("lastName", event.target.value)} />
        <Field label="Email" type="email" required value={form.email} onChange={(event) => change("email", event.target.value)} />
      </div>
      <hr className="sl-divider" />
      <h2>Параметры тренировок</h2>
      <ProfilePreferences value={form} change={change} />
      <ProfileLimits value={form} change={change} />
      <QueryState query={catalog} />
      {catalog.data && <MusclePicker groups={catalog.data.muscleGroups} selected={form.targetMuscleGroupIds ?? []}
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
