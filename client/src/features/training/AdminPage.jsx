import { useEffect, useRef, useState } from "react";
import { useConfirm } from "../../components/Modal.jsx";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { demographicFormValues, demographicPayload, latestBirthDate, sexOptions } from "../auth/demographics.js";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { ExerciseTechnique, levels, locations, measurementTypes, primaryGoals, trainingTypes } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState, Status } from "./ui.jsx";
import { WorkoutForm } from "./WorkoutsPage.jsx";
import { AdminDemographics } from "./AdminDemographics.jsx";
import { AdminActivity } from "./AdminActivity.jsx";

const roles = { client: "Клиент", admin: "Администратор" };
const states = { active: "Активен", onboarding: "Настройка профиля", blocked: "Заблокирован" };

function UserForm({ item, onClose, onSave }) {
  const [form, setForm] = useState({
    firstName: item?.firstName ?? "", lastName: item?.lastName ?? "", email: item?.email ?? "",
    role: item?.role ?? "client", status: item?.status ?? "onboarding", password: "", ...demographicFormValues(item)
  });
  const action = useAction();
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={(event) => {
      event.preventDefault();
      action.run(async () => {
        const body = { ...form, ...demographicPayload(form), password: form.password || undefined };
        const user = await trainingRequest(item ? `/admin/users/${item.id}` : "/admin/users", { method: item ? "PUT" : "POST", body });
        onSave(user);
      });
    }}>
      <h2>{item ? "Редактирование пользователя" : "Новый пользователь"}</h2>
      <div className="sl-fields">
        <Field label="Имя" required maxLength={100} value={form.firstName} onChange={change("firstName")} />
        <Field label="Фамилия" maxLength={100} value={form.lastName} onChange={change("lastName")} />
        <Field label="Email" type="email" required value={form.email} onChange={change("email")} />
        <Field label="Пол"><Options options={sexOptions} value={form.sex} onChange={change("sex")} /></Field>
        <Field label="Дата рождения" type="date" min="0001-01-01" max={latestBirthDate()} value={form.birthDate}
          onChange={change("birthDate")} />
        <Field label={item ? "Новый пароль" : "Пароль"} type="password" autoComplete="new-password" minLength={8} maxLength={72} required={!item} value={form.password} onChange={change("password")} />
        <Field label="Роль"><Options options={roles} value={form.role} onChange={change("role")} /></Field>
        <Field label="Статус"><Options options={states} value={form.status} onChange={change("status")} /></Field>
      </div>
      <ErrorMessage message={action.error} />
      <div className="sl-actions"><Button variant="quiet" onClick={onClose}>Закрыть</Button><Button type="submit" disabled={action.busy}>Сохранить пользователя</Button></div>
    </form>
  </Card>;
}

function ExerciseForm({ item, groups, onClose, onSave }) {
  const [form, setForm] = useState({
    name: item?.name ?? "", description: item?.description ?? "", instructions: item?.instructions ?? "",
    difficulty: item?.difficulty ?? "beginner", measurementType: item?.measurementType ?? "reps",
    muscleGroupIds: item?.muscleGroups.map(({ muscleGroup }) => muscleGroup.id) ?? [],
    media: item?.media.map((entry) => ({ key: entry.id, ...entry })) ?? []
  });
  const [mediaSequence, setMediaSequence] = useState(0);
  const action = useAction();
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  function updateMedia(index, field, value) {
    setForm((current) => ({
      ...current, media: current.media.map((entry, position) => position === index ? { ...entry, [field]: value } : entry)
    }));
  }
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={(event) => {
      event.preventDefault();
      action.run(async () => {
        const body = { ...form, media: form.media.map(({ mediaType, url, caption }) => ({ mediaType, url, caption: caption || undefined })) };
        await trainingRequest(item ? `/admin/exercises/${item.id}` : "/admin/exercises", { method: item ? "PUT" : "POST", body });
        onSave();
      });
    }}>
      <h2>{item ? "Редактирование упражнения" : "Новое упражнение"}</h2>
      <div className="sl-fields">
        <Field label="Название" maxLength={150} required value={form.name} onChange={change("name")} />
        <Field label="Уровень"><Options options={levels} value={form.difficulty} onChange={change("difficulty")} /></Field>
        <Field label="Измерение"><Options options={measurementTypes} value={form.measurementType} onChange={change("measurementType")} /></Field>
      </div>
      <Field label="Описание"><textarea required maxLength={4000} value={form.description} onChange={change("description")} /></Field>
      <Field label="Инструкция"><textarea required maxLength={8000} value={form.instructions} onChange={change("instructions")} /></Field>
      <fieldset className="sl-fieldset"><legend>Группы мышц</legend><div className="sl-row">
        {groups.map(({ id, name }) => <label className="sl-check" key={id}>
          <input type="checkbox" checked={form.muscleGroupIds.includes(id)} onChange={(event) => {
            const checked = event.target.checked;
            setForm((current) => ({
              ...current, muscleGroupIds: checked ? [...current.muscleGroupIds, id] : current.muscleGroupIds.filter((value) => value !== id)
            }));
          }} />{name}
        </label>)}
      </div></fieldset>
      <h3>Демонстрационные материалы</h3>
      {form.media.map((entry, index) => <fieldset key={entry.key} className="sl-fieldset">
        <legend>Материал {index + 1}</legend>
        <div className="sl-fields">
          <Field label="Тип"><Options options={{ image: "Изображение", video: "Видео" }} value={entry.mediaType}
            onChange={(event) => updateMedia(index, "mediaType", event.target.value)} /></Field>
          <Field label="Ссылка" placeholder="https://… или /exercise-demos/…" required maxLength={1000} value={entry.url} onChange={(event) => updateMedia(index, "url", event.target.value)} />
          <Field label="Подпись" maxLength={255} value={entry.caption ?? ""} onChange={(event) => updateMedia(index, "caption", event.target.value)} />
        </div>
        <div className="sl-actions sl-admin-media-actions"><Button variant="danger" onClick={() => setForm((current) => ({
          ...current, media: current.media.filter((_, position) => position !== index)
        }))}>Убрать материал</Button></div>
      </fieldset>)}
      <div><Button variant="secondary" disabled={form.media.length >= 8} onClick={() => {
        setForm((current) => ({ ...current, media: [...current.media, { key: `new-${mediaSequence}`, mediaType: "image", url: "", caption: "" }] }));
        setMediaSequence((value) => value + 1);
      }}>Добавить материал</Button></div>
      <ErrorMessage message={action.error} />
      <div className="sl-actions"><Button variant="quiet" onClick={onClose}>Закрыть</Button><Button type="submit" disabled={action.busy}>Сохранить упражнение</Button></div>
    </form>
  </Card>;
}

function TemplateForm({ item, catalog, onClose, onSave }) {
  const [form, setForm] = useState({
    level: item?.level ?? "beginner", location: item?.location ?? "both",
    type: item?.type ?? "functional", goals: item?.goals ?? [],
    minutes: item?.minutes ?? 20, weekly: item?.weekly ?? 3
  });
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const workout = item && {
    ...item, workoutExercises: item.exercises.map(({ exercise, sets }) => ({
      exercise, plannedSets: sets.length, plannedSetDetails: sets
    }))
  };
  return <>
    <h2>{item ? "Редактирование общей программы" : "Новая общая программа"}</h2>
    <WorkoutForm catalog={catalog} workout={workout} onClose={onClose} submitLabel="Сохранить программу" onSave={async (plan) => {
      const body = { ...plan, ...form, minutes: Number(form.minutes), weekly: Number(form.weekly) };
      await trainingRequest(item ? `/admin/templates/${item.key}` : "/admin/templates", { method: item ? "PUT" : "POST", body });
      onSave();
    }}>
      <div className="sl-fields">
        <Field label="Уровень"><Options options={levels} value={form.level} onChange={change("level")} /></Field>
        <Field label="Место"><Options options={{ ...locations, both: "Дома или в зале" }} value={form.location} onChange={change("location")} /></Field>
        <Field label="Тип"><Options options={trainingTypes} value={form.type} onChange={change("type")} /></Field>
        <Field label="Длительность, мин" type="number" min={15} max={180} required value={form.minutes} onChange={change("minutes")} />
        <Field label="Тренировок в неделю" type="number" min={1} max={7} required value={form.weekly} onChange={change("weekly")} />
      </div>
      <fieldset className="sl-fieldset"><legend>Цели</legend><div className="sl-row">
        {Object.entries(primaryGoals).map(([goal, label]) => <label className="sl-check" key={goal}>
          <input type="checkbox" checked={form.goals.includes(goal)} onChange={(event) => {
            const checked = event.target.checked;
            setForm((current) => ({
              ...current, goals: checked ? [...current.goals, goal] : current.goals.filter((value) => value !== goal)
            }));
          }} />{label}
        </label>)}
      </div></fieldset>
    </WorkoutForm>
  </>;
}

const sections = {
  stats: ["Статистика"],
  users: ["Пользователи", "Добавить пользователя"],
  exercises: ["Упражнения", "Добавить упражнение"],
  templates: ["Общие программы", "Добавить программу"]
};

export function AdminPage() {
  const { section } = useParams();
  if (!Object.hasOwn(sections, section)) return <Navigate to="/dashboard/admin/users" replace />;
  return <AdminSection key={section} section={section} />;
}

function AdminSection({ section }) {
  const showConfirmation = useConfirm();
  const { user, setUser } = useAuth();
  const query = useQuery(user.role === "admin" ? "/admin" : null);
  const [editing, setEditing] = useState(null);
  const editor = useRef(null);
  const action = useAction();
  const data = query.data;
  useEffect(() => {
    if (!editing || !editor.current) return;
    editor.current.focus({ preventScroll: true });
    editor.current.scrollIntoView({ block: "start" });
  }, [editing]);
  if (user.role !== "admin") return <Empty title="Нет доступа к управлению"><Button to="/dashboard">На главную</Button></Empty>;
  if (section === "stats") return <div className="sl-stack">
    <PageHeader title="Статистика" />
    <QueryState query={query} />
    {data && <div className="sl-grid">
      {Object.entries({
        "Пользователей": data.users.length, "Упражнений": data.exercises.length, "Программы пользователей": data.stats.workouts,
        "Завершённых занятий": data.stats.completed, "Замеров": data.stats.measurements
      }).map(([label, value]) => <Card key={label} className="sl-tint"><h3>{label}</h3><strong className="sl-metric">{value}</strong></Card>)}
    </div>}
    <AdminActivity />
    <AdminDemographics />
  </div>;
  const close = () => setEditing(null);
  function afterSave(updated) {
    if (updated?.id === user.id) setUser(updated);
    close();
    query.reload();
  }
  return <div className="sl-stack">
    <PageHeader title={sections[section][0]} />
    <QueryState query={query} />
    {data && <>
      <div className="sl-row sl-between">
        <Button onClick={() => setEditing("new")}>{sections[section][1]}</Button>
      </div>
      {editing && <div ref={editor} className="sl-stack sl-admin-editor" tabIndex={-1}>
      {section === "users" && <UserForm key={editing.id ?? editing} item={editing === "new" ? undefined : editing}
        onClose={close} onSave={afterSave} />}
      {section === "exercises" && <ExerciseForm key={editing.id ?? editing} item={editing === "new" ? undefined : editing}
        groups={data.muscleGroups} onClose={close} onSave={afterSave} />}
      {section === "templates" && <TemplateForm key={editing.key ?? editing} item={editing === "new" ? undefined : editing}
        catalog={data.exercises} onClose={close} onSave={afterSave} />}</div>}
      <ErrorMessage message={action.error} />
      {section === "templates" ? <div className="sl-grid">{data.templates.map((item) => <Card key={item.key} className="sl-stack sl-compact sl-collection-card">
        <div className="sl-row sl-between"><h3>{item.title}</h3><Status>{levels[item.level]}</Status></div>
        <p className="sl-muted">{item.minutes} мин · {item.exercises.map(({ exercise }) => exercise.name).join(" · ")}</p>
        <div className="sl-row sl-collection-card-actions"><Button variant="secondary" onClick={() => setEditing(item)}>Редактировать</Button>
          <Button variant="danger" disabled={action.busy} onClick={() => showConfirmation({
            title: "Удалить общую программу?", message: `«${item.title}» будет удалена из рекомендаций. Сохранённые копии пользователей останутся доступны.`, label: "Удалить",
            onConfirm: () => action.run(async () => {
              await trainingRequest(`/admin/templates/${item.key}`, { method: "DELETE" });
              afterSave();
            })
          })}>Удалить</Button></div>
      </Card>)}</div> : <div className="sl-grid">{data[section].map((item) => <Card key={item.id} className="sl-stack sl-compact sl-collection-card">
        {section === "exercises" && <ExercisePreview exercise={item} />}
        <div className="sl-row sl-between">
          <h3>{section === "users" ? `${item.firstName} ${item.lastName}` : item.name}</h3>
          <Status>{section === "users" ? roles[item.role] : levels[item.difficulty]}</Status>
        </div>
        {section === "users" ? (
          <p className="sl-muted">{item.email} · {states[item.status]} · Ошибок входа: {item.failedLoginAttempts}</p>
        ) : <>
          <p className="sl-muted">{item.muscleGroups.map(({ muscleGroup }) => muscleGroup.name).join(", ") || measurementTypes[item.measurementType]}</p>
          <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={item} /></details>
        </>}
        <div className="sl-row sl-collection-card-actions">
          <Button variant="secondary" onClick={() => setEditing(item)}>Редактировать</Button>
          {(section !== "users" || item.id !== user.id) && <Button variant="danger" disabled={action.busy} onClick={() => {
            showConfirmation({
              title: section === "users" ? "Удалить пользователя?" : "Убрать запись из каталога?",
              message: section === "users" ? item.email : item.name,
              label: section === "users" ? "Удалить пользователя" : "Убрать из каталога",
              onConfirm: () => action.run(async () => {
                await trainingRequest(`/admin/${section}/${item.id}`, { method: "DELETE" });
                afterSave();
              })
            });
          }}>Удалить</Button>}
        </div>
      </Card>)}</div>}
    </>}
  </div>;
}
