import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { optionalNumber, trainingRequest, useAction, useQuery } from "./api.js";
import { ExerciseNumbers, exerciseMeasures, measures, PlannedExerciseNumbers, plannedRepsAt } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, PageHeader, QueryState, Status } from "./ui.jsx";

export function WorkoutsPage() {
  const workouts = useQuery("/workouts");
  const recommended = useQuery("/recommendations");
  const action = useAction();
  const navigate = useNavigate();
  return <div className="sl-stack">
    <PageHeader title="Тренировки" description="Составляйте свои программы или выбирайте готовые" />
    <div><Button to="/dashboard/workouts/new">Создать тренировку</Button></div>
    <QueryState query={workouts} />
    {workouts.data && (workouts.data.length ? <div className="sl-grid">{workouts.data.map((item) => (
      <Card className="sl-stack sl-compact" key={item.id}>
        <div className="sl-row sl-between"><h2>{item.title}</h2><Status>{item.workoutExercises.length} упр.</Status></div>
        {item.description && <p className="sl-muted">{item.description}</p>}
        <details><summary>Состав тренировки</summary><ol>{item.workoutExercises.map((row) => (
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
        <details open><summary>Почему эта программа</summary><ul>{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></details>
        <div><Button disabled={action.busy} onClick={() => action.run(async () => {
          const copy = await trainingRequest(`/recommendations/${item.key}`, { method: "POST" });
          navigate(`/dashboard/workouts/${copy.id}/edit`);
        })}>Добавить к моим тренировкам</Button></div>
      </Card>
    ))}</div> : <Empty title="Подходящих программ пока нет"><Button variant="secondary" to="/dashboard/profile">Проверить настройки профиля</Button></Empty>)}
  </div>;
}

let rowSequence = 0;
const planKeys = Object.keys(measures).filter((key) => key !== "reps").map((key) => measures[key].plan);
const tracksReps = (exercise) => exerciseMeasures(exercise.measurementType).includes("reps");
const repsSet = (reps = "") => ({ key: ++rowSequence, reps });

function newRow(exercise) {
  const values = Object.fromEntries(exerciseMeasures(exercise.measurementType)
    .filter((key) => key !== "reps").map((key) => [measures[key].plan, measures[key].preset]));
  const sets = tracksReps(exercise) ? { repetitionSets: [repsSet()] } : { plannedSets: 3 };
  return {
    key: ++rowSequence, exerciseId: exercise.id, restSeconds: 45,
    ...sets, ...values
  };
}

function editRow(row) {
  return {
    ...row, key: ++rowSequence,
    repetitionSets: tracksReps(row.exercise)
      ? Array.from({ length: row.plannedSets }, (_, index) => repsSet(plannedRepsAt(row, index)))
      : null
  };
}

function WorkoutForm({ catalog, workout, initialExercise }) {
  const navigate = useNavigate();
  const action = useAction();
  const [title, setTitle] = useState(workout?.title ?? "");
  const [description, setDescription] = useState(workout?.description ?? "");
  const [rows, setRows] = useState(() => workout ? workout.workoutExercises.map(editRow) :
    initialExercise ? [newRow(initialExercise)] : []);
  const [selected, setSelected] = useState("");
  function updateRow(index, update) {
    setRows((current) => current.map((row, position) => index === position ? update(row) : row));
  }
  function change(index, key, value) {
    updateRow(index, (row) => ({ ...row, [key]: value }));
  }
  function updateSets(index, update) {
    updateRow(index, (row) => ({ ...row, repetitionSets: update(row.repetitionSets) }));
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
      const exercises = rows.map(({ exerciseId, plannedSets, restSeconds, repetitionSets, ...plan }) => ({
        exerciseId, plannedSets: repetitionSets?.length ?? Number(plannedSets), restSeconds: optionalNumber(restSeconds),
        plannedRepsBySet: repetitionSets?.map(({ reps }) => Number(reps)),
        ...Object.fromEntries(planKeys.map((key) => [key, optionalNumber(plan[key])]))
      }));
      await trainingRequest(workout ? `/workouts/${workout.id}` : "/workouts", {
        method: workout ? "PUT" : "POST", body: { title, description, exercises }
      });
      navigate("/dashboard/workouts");
    });
  }
  return <form className="sl-form" onSubmit={submit}>
    <Card className="sl-stack">
      <Field label="Название" required maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} />
      <Field label="Описание"><textarea maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
    </Card>
    {rows.map((row, index) => {
      const exercise = catalog.find((item) => item.id === row.exerciseId) ?? row.exercise;
      return <Card key={row.key} className="sl-stack sl-compact">
        <div className="sl-row sl-between"><h3>{index + 1}. {exercise.name}</h3>
          <div className="sl-row">
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вверх`} disabled={!index} onClick={() => move(index, -1)}>↑</Button>
            <Button variant="quiet" aria-label={`Переместить ${exercise.name} вниз`} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>↓</Button>
            <Button variant="danger" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>Убрать</Button>
          </div>
        </div>
        <div className="sl-fields">
          {!row.repetitionSets && <Field label="Подходы" type="number" min="1" max="20" required value={row.plannedSets} onChange={(event) => change(index, "plannedSets", event.target.value)} />}
          <ExerciseNumbers planned omitReps type={exercise.measurementType} values={row} change={(key, value) => change(index, key, value)} />
          <Field label="Отдых, с" type="number" min="0" max="3600" value={row.restSeconds ?? ""} onChange={(event) => change(index, "restSeconds", event.target.value)} />
        </div>
        {row.repetitionSets && <>
          {row.repetitionSets.map((set, setIndex) => (
            <fieldset className="sl-fieldset sl-planned-set" key={set.key}>
              <legend>Подход {setIndex + 1}</legend>
              <ExerciseNumbers type="reps" values={set} change={(_key, reps) => updateSets(index,
                (sets) => sets.map((item) => item.key === set.key ? { ...item, reps } : item)
              )} />
              {row.repetitionSets.length > 1 && <Button variant="danger" aria-label={`Удалить подход ${setIndex + 1}`}
                onClick={() => updateSets(index, (sets) => sets.filter((item) => item.key !== set.key))}>Удалить</Button>}
            </fieldset>
          ))}
          <div><Button variant="secondary" disabled={row.repetitionSets.length >= 20} onClick={() => {
            const set = repsSet();
            updateSets(index, (sets) => [...sets, set]);
          }}>Добавить подход</Button></div>
        </>}
      </Card>;
    })}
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
    <div className="sl-actions"><Button to="/dashboard/workouts" variant="quiet">Назад</Button>
      <Button type="submit" disabled={!rows.length || action.busy}>Сохранить тренировку</Button></div>
  </form>;
}

export function WorkoutEditorPage() {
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
      workout={existing} initialExercise={catalog.data.exercises.find((item) => item.id === params.get("exercise"))} />}
  </div>;
}
