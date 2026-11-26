import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { levels, measurementTypes } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState, Status } from "./ui.jsx";

const roles = { client: "Клиент", admin: "Администратор" };
const states = { active: "Активен", onboarding: "Настройка профиля", blocked: "Заблокирован" };

function UserForm({ item, onClose, onSave }) {
  const [form, setForm] = useState({
    firstName: item?.firstName ?? "", lastName: item?.lastName ?? "", email: item?.email ?? "",
    role: item?.role ?? "client", status: item?.status ?? "onboarding", password: ""
  });
  const action = useAction();
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={(event) => {
      event.preventDefault();
      action.run(async () => {
        const body = { ...form, password: form.password || undefined };
        const user = await trainingRequest(item ? `/admin/users/${item.id}` : "/admin/users", { method: item ? "PUT" : "POST", body });
        onSave(user);
      });
    }}>
      <h2>{item ? "Редактирование пользователя" : "Новый пользователь"}</h2>
      <div className="sl-fields">
        <Field label="Имя" required maxLength={100} value={form.firstName} onChange={change("firstName")} />
        <Field label="Фамилия" maxLength={100} value={form.lastName} onChange={change("lastName")} />
        <Field label="Email" type="email" required value={form.email} onChange={change("email")} />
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
          <Field label="Ссылка" required maxLength={1000} value={entry.url} onChange={(event) => updateMedia(index, "url", event.target.value)} />
          <Field label="Подпись" maxLength={255} value={entry.caption ?? ""} onChange={(event) => updateMedia(index, "caption", event.target.value)} />
        </div>
        <div className="sl-actions"><Button variant="danger" onClick={() => setForm((current) => ({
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

export function AdminPage() {
  const { user, setUser } = useAuth();
  const query = useQuery(user.role === "admin" ? "/admin" : null);
  const [section, setSection] = useState("users");
  const [editing, setEditing] = useState(null);
  const action = useAction();
  const data = query.data;
  if (user.role !== "admin") return <Empty title="Нет доступа к управлению"><Button to="/dashboard">На главную</Button></Empty>;
  const close = () => setEditing(null);
  function afterSave(updated) {
    if (updated?.id === user.id) setUser(updated);
    close();
    query.reload();
  }
  return <div className="sl-stack">
    <PageHeader title="Управление приложением" description="Пользователи, каталог упражнений и статистика" />
    <QueryState query={query} />
    {data && <>
      <div className="sl-grid">
        {Object.entries({
          "Пользователей": data.users.length, "Упражнений": data.exercises.length, "Программ": data.stats.workouts,
          "Завершённых занятий": data.stats.completed, "Замеров": data.stats.measurements
        }).map(([label, value]) => <Card key={label} className="sl-tint"><h3>{label}</h3><strong className="sl-metric">{value}</strong></Card>)}
      </div>
      <div className="sl-row sl-between">
        <div className="sl-row">{[["users", "Пользователи"], ["exercises", "Упражнения"]].map(([key, label]) => (
          <Button aria-pressed={section === key} key={key} variant={section === key ? "secondary" : "quiet"}
            onClick={() => { setSection(key); close(); }}>{label}</Button>
        ))}</div>
        <Button onClick={() => setEditing("new")}>{section === "users" ? "Добавить пользователя" : "Добавить упражнение"}</Button>
      </div>
      {editing && (section === "users" ? <UserForm key={editing.id ?? editing} item={editing === "new" ? undefined : editing}
        onClose={close} onSave={afterSave} /> : <ExerciseForm key={editing.id ?? editing} item={editing === "new" ? undefined : editing}
        groups={data.muscleGroups} onClose={close} onSave={afterSave} />)}
      <ErrorMessage message={action.error} />
      <div className="sl-grid">{data[section].map((item) => <Card key={item.id} className="sl-stack sl-compact">
        <div className="sl-row sl-between">
          <h3>{section === "users" ? `${item.firstName} ${item.lastName}` : item.name}</h3>
          <Status>{section === "users" ? roles[item.role] : levels[item.difficulty]}</Status>
        </div>
        <p className="sl-muted">{section === "users" ? `${item.email} · ${states[item.status]} · Ошибок входа: ${item.failedLoginAttempts}` : item.description}</p>
        <div className="sl-row">
          <Button variant="secondary" onClick={() => setEditing(item)}>Редактировать</Button>
          {(section !== "users" || item.id !== user.id) && <Button variant="danger" disabled={action.busy} onClick={() => {
            if (window.confirm(section === "users" ? `Удалить пользователя ${item.email}?` : `Убрать «${item.name}» из каталога?`)) {
              action.run(async () => {
                await trainingRequest(`/admin/${section}/${item.id}`, { method: "DELETE" });
                afterSave();
              });
            }
          }}>Удалить</Button>}
        </div>
      </Card>)}</div>
    </>}
  </div>;
}
