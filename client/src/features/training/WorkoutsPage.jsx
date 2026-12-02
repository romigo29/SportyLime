import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { optionalNumber } from "./values.js";
import { ExerciseNumbers, exerciseMeasures, measures, PlannedExerciseNumbers, plannedSetAt } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, PageHeader, QueryState, Status } from "./ui.jsx";

export function WorkoutsPage() {
  const workouts = useQuery("/workouts");
  const recommended = useQuery("/recommendations");
  const action = useAction();
  const navigate = useNavigate();
  return <div className="sl-stack">
    <PageHeader title="Тренировки" />
    <div><Button to="/dashboard/workouts/new">Создать тренировку</Button></div>
    <QueryState query={workouts} />
    {workouts.data && (workouts.data.length ? <div className="sl-grid">{workouts.data.map((item) => (
      <Card className="sl-stack sl-compact" key={item.id}>
        <div className="sl-row sl-between"><h2>{item.title}</h2><Status>{item.workoutExercises.length} упр.</Status></div>
        <details><summary>Состав тренировки</summary>
          {item.description && <p className="sl-muted">{item.description}</p>}
          <ol>{item.workoutExercises.map((row) => (
          <li key={row.id}>{row.exercise.name} · {row.plannedSets} подх.<PlannedExerciseNumbers row={row} /></li>
        ))}</ol></details>
        <div className="sl-row"><Button variant="secondary" to={`/dashboard/workouts/${item.id}/edit`}>Редактировать</Button>
          <Button to={`/dashboard/calendar?plan=${item.id}`}>Назначить</Button></div>
      </Card>
    ))}</div> : <Empty title="Своих тренировок пока нет"><p>Создайте тренировку или добавьте программу из подборки.</p></Empty>)}
    <h2 className="sl-section-title">Рекомендации</h2>
    <QueryState query={recommended} /><ErrorMessage message={action.error} />
    {recommended.data && (recommended.data.length ? <div className="sl-grid">{recommended.data.map((item) => (
      <Card className="sl-tint sl-stack sl-compact" key={item.key}>
        <div className="sl-row sl-between"><h3>{item.title}</h3><Status>≈ {item.minutes} мин</Status></div>
        <p>{item.description}</p>
        <p className="sl-muted">{item.exercises.map(({ name }) => name).join(" · ")}</p>
        <details><summary>Почему эта программа</summary><ul>{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></details>
        <div><Button disabled={action.busy} onClick={() => action.run(async () => {
          const copy = await trainingRequest(`/recommendations/${item.key}`, { method: "POST" });
          navigate(`/dashboard/workouts/${copy.id}/edit`);
        })}>Добавить к моим тренировкам</Button></div>
      </Card>
    ))}</div> : <Empty title="Подходящих программ пока нет"><Button variant="secondary" to="/dashboard/profile">Проверить настройки профиля</Button></Empty>)}
  </div>;
}

let rowSequence = 0;
const setKeys = (exercise) => [...exerciseMeasures(exercise.measurementType), "restSeconds"];
const newSet = (values) => ({ ...values, key: ++rowSequence });

function newRow(exercise) {
  const values = Object.fromEntries(setKeys(exercise).map((key) => [key, measures[key].preset ?? ""]));
  return { key: ++rowSequence, exercise, sets: [newSet(values)] };
}

function editRow(row) {
  return {
    exercise: row.exercise, key: ++rowSequence,
    sets: Array.from({ length: row.plannedSets }, (_, index) => newSet(plannedSetAt(row, index)))
  };
}

function WorkoutSets({ exercise, sets, update }) {
  const keys = setKeys(exercise);
  return <div className="sl-set-rows" style={{ "--set-columns": keys.length }}>
    <div className="sl-set-row sl-set-header" aria-hidden="true">
      <span>№</span>
      {keys.map((key) => <span key={key}>{measures[key].column ?? measures[key].label}</span>)}
    </div>
    {sets.map((set, index) => (
      <div className="sl-set-row sl-set-entry" role="group" aria-label={`Подход ${index + 1}`} key={set.key}>
        <span className="sl-set-number" aria-hidden="true">{index + 1}</span>
        <ExerciseNumbers keys={keys} hideLabels values={set} change={(key, value) => update(
          (items) => items.map((item) => item.key === set.key ? { ...item, [key]: value } : item)
        )} />
        {sets.length > 1 && <Button variant="quiet" aria-label={`Удалить подход ${index + 1}`}
          onClick={() => update((items) => items.filter((item) => item.key !== set.key))}>×</Button>}
      </div>
    ))}
    <div><Button variant="secondary" disabled={sets.length >= 20} onClick={() => {
      const next = newSet(sets.at(-1));
      update((items) => [...items, next]);
    }}>+ Добавить подход</Button></div>
  </div>;
}

export function WorkoutForm({ catalog, workout, initialExercise, onSave, onClose, children, submitLabel = "Сохранить тренировку" }) {
  const action = useAction();
  const [title, setTitle] = useState(workout?.title ?? "");
  const [description, setDescription] = useState(workout?.description ?? "");
  const [rows, setRows] = useState(() => workout ? workout.workoutExercises.map(editRow) :
    initialExercise ? [newRow(initialExercise)] : []);
  const [selected, setSelected] = useState("");
  function updateSets(rowKey, update) {
    setRows((current) => current.map((row) => row.key === rowKey ? { ...row, sets: update(row.sets) } : row));
  }
  function move(index, offset) {
    setRows((current) => {
      const updated = [...current];
      [updated[index], updated[index + offset]] = [updated[index + offset], updated[index]];
      return updated;
    });
  }
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      const exercises = rows.map(({ exercise, sets }) => ({
        exerciseId: exercise.id,
        sets: sets.map((set) => Object.fromEntries(setKeys(exercise).map((key) => [key, optionalNumber(set[key])])))
      }));
      await onSave({ title, description, exercises });
    });
  }
  return <form className="sl-form" onSubmit={submit}>
    <Card className="sl-stack">
      <Field label="Название" required maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} />
      <Field label="Описание"><textarea maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
      {children}
    </Card>
    {rows.map(({ key, exercise, sets }, index) => (
      <Card key={key} className="sl-stack">
        <div className="sl-row sl-between"><h3>{index + 1}. {exercise.name}</h3>
          <div className="sl-row">
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вверх`} disabled={!index} onClick={() => move(index, -1)}>↑</Button>
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вниз`} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>↓</Button>
            <Button variant="danger" onClick={() => setRows((current) => current.filter((item) => item.key !== key))}>Убрать</Button>
          </div>
        </div>
        <WorkoutSets exercise={exercise} sets={sets} update={(operation) => updateSets(key, operation)} />
      </Card>
    ))}
    <Card className="sl-stack sl-compact">
      <Field label="Упражнение из каталога"><select value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Выберите упражнение</option>
        {catalog.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
      </select></Field>
      <div><Button variant="secondary" disabled={!selected || rows.length >= 30} onClick={() => {
        const row = newRow(catalog.find((exercise) => exercise.id === selected));
        setRows((current) => [...current, row]);
        setSelected("");
      }}>Добавить упражнение</Button></div>
    </Card>
    <ErrorMessage message={action.error} />
    <div className="sl-actions"><Button onClick={onClose} variant="quiet">Назад</Button>
      <Button type="submit" disabled={!rows.length || action.busy}>{submitLabel}</Button></div>
  </form>;
}

export function WorkoutEditorPage() {
  const navigate = useNavigate();
  const { workoutId } = useParams();
  const [params] = useSearchParams();
  const catalog = useQuery("/catalog");
  const workouts = useQuery(workoutId ? "/workouts" : null);
  const existing = workouts.data?.find((item) => item.id === workoutId);
  return <div className="sl-stack">
    <PageHeader title={workoutId ? "Редактирование тренировки" : "Новая тренировка"} />
    <QueryState query={catalog} /><QueryState query={workouts} />
    {workoutId && workouts.data && !existing && <Empty title="Тренировка не найдена"><Button to="/dashboard/workouts">К тренировкам</Button></Empty>}
    {catalog.data && (!workoutId || existing) && <WorkoutForm key={workoutId ?? params.get("exercise")} catalog={catalog.data.exercises}
      workout={existing} onClose={() => navigate("/dashboard/workouts")} onSave={async (body) => {
        await trainingRequest(existing ? `/workouts/${existing.id}` : "/workouts", { method: existing ? "PUT" : "POST", body });
        navigate("/dashboard/workouts");
      }} initialExercise={catalog.data.exercises.find((item) => item.id === params.get("exercise"))} />}
  </div>;
}
