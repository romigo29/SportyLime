import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useConfirm } from "../../components/Modal.jsx";
import { CardCarousel } from "./CardCarousel.jsx";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { MusclePicker } from "./MusclePicker.jsx";
import { optionalNumber } from "./values.js";
import { ExerciseNumbers, exerciseMeasures, locations, measures, plannedSetAt, trainingTypes } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, PageHeader, QueryState, Status } from "./ui.jsx";

function WorkoutExerciseTiles({ exercises }) {
  return <ol className="sl-exercise-tiles">{exercises.slice(0, 4).map(({ key, exercise }) => <li key={key}>
    <ExercisePreview exercise={exercise} />
    <strong>{exercise.name}</strong>
  </li>)}</ol>;
}

export function WorkoutsPage() {
  const workouts = useQuery("/workouts");
  const recommended = useQuery("/recommendations");
  const action = useAction();
  const confirm = useConfirm();
  const navigate = useNavigate();
  return <div className="sl-stack">
    <PageHeader title="Тренировки" />
    <div className="sl-row"><Button to="/dashboard/workouts/new">Создать тренировку</Button>
      <Button variant="secondary" to="/dashboard/workouts/week">Составить неделю</Button></div>
    <QueryState query={workouts} />
    {workouts.data && (workouts.data.length ? <div className="sl-grid sl-card-grid">{workouts.data.map((item) => (
      <Card className="sl-stack sl-compact sl-collection-card" key={item.id}>
        <h2>{item.title}</h2>
        <Status>{item.workoutExercises.length} упр.</Status>
        {item.description && <p className="sl-muted">{item.description}</p>}
        <WorkoutExerciseTiles exercises={item.workoutExercises.map(({ id, exercise }) => ({ key: id, exercise }))} />
        <div className="sl-row sl-collection-card-actions">
          <Button disabled={action.busy} onClick={() => action.run(async () => {
            const session = await trainingRequest(`/workouts/${item.id}/start`, { method: "POST" });
            navigate(`/dashboard/calendar/session/${session.id}`);
          })}>Начать сейчас</Button>
          <Button variant="secondary" to={`/dashboard/workouts/${item.id}/edit`}>Редактировать</Button>
          <Button variant="secondary" to={`/dashboard/calendar?plan=${item.id}`}>Назначить</Button>
          <Button variant="danger" disabled={action.busy} onClick={() => confirm({
            title: "Удалить тренировку?", message: `«${item.title}» будет удалена из списка тренировок. Назначенные занятия и история сохранятся.`, label: "Удалить",
            onConfirm: () => action.run(async () => {
              await trainingRequest(`/workouts/${item.id}`, { method: "DELETE" });
              workouts.reload();
            })
          })}>Удалить</Button>
        </div>
      </Card>
    ))}</div> : <Empty title="Своих тренировок пока нет"><p>Создайте тренировку или добавьте программу из подборки.</p></Empty>)}
    <h2 className="sl-section-title">Рекомендации</h2>
    <QueryState query={recommended} /><ErrorMessage message={action.error} />
    {recommended.data && (recommended.data.length ? <CardCarousel label="Рекомендации">{recommended.data.map((item) => (
      <Card className="sl-tint sl-stack sl-compact sl-collection-card" key={item.key}>
        <h3>{item.title}</h3>
        <Status>{item.exercises.length} упр. · ≈ {item.minutes} мин</Status>
        <div className="sl-row">
          <Status tone="gray">{locations[item.location]}</Status>
          <Status tone="gray">{trainingTypes[item.type]}</Status>
        </div>
        <p>{item.description}</p>
        <WorkoutExerciseTiles exercises={item.exercises.map((exercise, index) => ({ key: index, exercise }))} />
        <div className="sl-collection-card-actions"><Button disabled={action.busy} onClick={() => action.run(async () => {
          const copy = await trainingRequest(`/recommendations/${item.key}`, { method: "POST" });
          navigate(`/dashboard/workouts/${copy.id}/edit`);
        })}>Добавить к моим тренировкам</Button></div>
      </Card>
    ))}</CardCarousel> : <Empty title="Подходящих программ пока нет"><Button variant="secondary" to="/dashboard/profile">Проверить настройки профиля</Button></Empty>)}
  </div>;
}

let rowSequence = 0;
const setKeys = (exercise) => [...exerciseMeasures(exercise.measurementType), "restSeconds"];
const newSet = (values) => ({ ...values, key: ++rowSequence });

export function newRow(exercise, templates, history) {
  const template = templates.find((item) => item.exercises.some(({ exerciseId }) => exerciseId === exercise.id));
  const templateSets = template?.exercises.find(({ exerciseId }) => exerciseId === exercise.id)?.sets;
  const previous = history.find(({ exerciseId }) => exerciseId === exercise.id)?.sets;
  const source = templateSets?.length ? templateSets : previous;
  const defaults = { reps: 8, durationSeconds: measures.durationSeconds.preset, restSeconds: measures.restSeconds.preset };
  const keys = setKeys(exercise);
  const usesHistory = templateSets?.some((set, index) => keys.some((key) => set[key] == null && previous?.[index]?.[key] != null));
  const sets = (source?.length ? source : [{}]).map((set, index) => newSet(Object.fromEntries(
    keys.map((key) => [key, set[key] ?? previous?.[index]?.[key] ?? defaults[key] ?? ""])
  )));
  const suggestion = templateSets?.length ? `Шаблон «${template.title}»${usesHistory ? " и последний результат" : ""}` :
    previous?.length ? "Последняя выполненная тренировка" : "Стартовые значения";
  return { key: ++rowSequence, exercise, sets, suggestion };
}

function suggestedTitle(rows) {
  if (!rows.length) return "";
  const groups = new Map();
  for (const { exercise } of rows) {
    for (const { muscleGroup } of exercise.muscleGroups ?? []) {
      groups.set(muscleGroup.name, (groups.get(muscleGroup.name) ?? 0) + 1);
    }
  }
  const focus = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name.toLocaleLowerCase("ru"));
  return (`Тренировка · ${focus.join(" и ") || rows[0].exercise.name}`).slice(0, 150);
}

function editRow(row) {
  return {
    exercise: row.exercise, key: ++rowSequence,
    sets: Array.from({ length: row.plannedSets }, (_, index) => newSet(plannedSetAt(row, index)))
  };
}

export function WorkoutSets({ exercise, sets, update }) {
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

export function WorkoutForm({
  catalog, workout, initialExercises = [], templates = [], history = [], onSave, onClose, children,
  submitLabel = "Сохранить тренировку", catalogInitiallyOpen = true
}) {
  const action = useAction();
  const [customTitle, setTitle] = useState(workout?.title ?? null);
  const [description, setDescription] = useState(workout?.description ?? "");
  const [rows, setRows] = useState(() => workout ? workout.workoutExercises.map(editRow) :
    initialExercises.map((exercise) => newRow(exercise, templates, history)));
  const [search, setSearch] = useState("");
  const [selectedMuscles, setSelectedMuscles] = useState([]);
  const title = customTitle ?? suggestedTitle(rows);
  const muscles = new Map(catalog.flatMap(({ muscleGroups }) =>
    muscleGroups.map(({ muscleGroup }) => [muscleGroup.id, muscleGroup])));
  const muscleOptions = [...muscles.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const searchTerm = search.trim().toLocaleLowerCase("ru");
  const choices = catalog.filter(({ name, muscleGroups }) => name.toLocaleLowerCase("ru").includes(searchTerm) &&
    (!selectedMuscles.length || muscleGroups.some(({ muscleGroup }) => selectedMuscles.includes(muscleGroup.id))));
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
    {rows.map(({ key, exercise, sets, suggestion }, index) => (
      <Card key={key} className="sl-stack">
        <div className="sl-row sl-between"><h3>{index + 1}. {exercise.name}</h3>
          <div className="sl-row">
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вверх`} disabled={!index} onClick={() => move(index, -1)}>↑</Button>
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вниз`} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>↓</Button>
            <Button variant="danger" onClick={() => setRows((current) => current.filter((item) => item.key !== key))}>Убрать</Button>
          </div>
        </div>
        <div className="sl-exercise-set-preview"><ExercisePreview exercise={exercise} /></div>
        {suggestion && <p className="sl-muted">Источник подсказки: {suggestion}</p>}
        <WorkoutSets exercise={exercise} sets={sets} update={(operation) => updateSets(key, operation)} />
      </Card>
    ))}
    <Card>
      <details open={catalogInitiallyOpen}>
        <summary>Добавить упражнение из каталога</summary>
        <div className="sl-stack sl-compact">
          <Field label="Поиск упражнения" type="search" placeholder="Поиск по названию" value={search}
            onChange={(event) => setSearch(event.target.value)} />
          {muscleOptions.length > 0 && <MusclePicker compact label="Фильтр по группам мышц" groups={muscleOptions}
            selected={selectedMuscles} onChange={setSelectedMuscles} />}
          {selectedMuscles.length > 0 && <div>
            <Button variant="quiet" onClick={() => setSelectedMuscles([])}>Сбросить выбор мышц</Button>
          </div>}
          {rows.length >= 30 && <p className="sl-muted">В тренировке может быть до 30 упражнений.</p>}
          {choices.length ? <ul className="sl-exercise-tiles">{choices.map((exercise) => <li key={exercise.id}>
            <ExercisePreview exercise={exercise} />
            <strong>{exercise.name}</strong>
            <Button variant="secondary" disabled={rows.length >= 30} aria-label={`Добавить: ${exercise.name}`}
              onClick={() => {
                const row = newRow(exercise, templates, history);
                setRows((current) => current.length < 30 ? [...current, row] : current);
              }}>Добавить</Button>
          </li>)}</ul> : <p className="sl-muted">Упражнения не найдены.</p>}
        </div>
      </details>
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
  const templates = useQuery("/recommendations");
  const history = useQuery("/workouts/recent-sets");
  const existing = workouts.data?.find((item) => item.id === workoutId);
  const exerciseIds = [...new Set(params.getAll("exercise"))].slice(0, 30);
  const exercisesById = new Map(catalog.data?.exercises.map((item) => [item.id, item]));
  const initialExercises = exerciseIds.map((id) => exercisesById.get(id)).filter(Boolean);
  return <div className="sl-stack">
    <PageHeader title={workoutId ? "Редактирование тренировки" : "Новая тренировка"} />
    <QueryState query={catalog} /><QueryState query={workouts} />
    <QueryState query={templates} /><QueryState query={history} />
    {workoutId && workouts.data && !existing && <Empty title="Тренировка не найдена"><Button to="/dashboard/workouts">К тренировкам</Button></Empty>}
    {catalog.data && (templates.data || templates.error) && (history.data || history.error) &&
      (!workoutId || existing) && <WorkoutForm key={workoutId ?? params.toString()} catalog={catalog.data.exercises}
      templates={templates.data} history={history.data} catalogInitiallyOpen={!existing}
      workout={existing} onClose={() => navigate("/dashboard/workouts")} onSave={async (body) => {
        await trainingRequest(existing ? `/workouts/${existing.id}` : "/workouts", { method: existing ? "PUT" : "POST", body });
        navigate("/dashboard/workouts");
      }} initialExercises={initialExercises} />}
  </div>;
}
