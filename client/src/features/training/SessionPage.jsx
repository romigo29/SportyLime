import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { formatDuration, formatMoment, formatNumber, optionalNumber } from "./values.js";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { DeleteHistoryWorkout } from "./DeleteHistoryWorkout.jsx";
import { exerciseMeasures, ExerciseTechnique, measures, plannedSetAt } from "./fields.jsx";
import { MuscleLoadMap, SessionWeekRecommendations } from "./MuscleLoadPage.jsx";
import { SessionMuscleLoad } from "./SessionMuscleLoad.jsx";
import { SessionExerciseMenu, SessionExerciseReplacement } from "./SessionExerciseOptions.jsx";
import { Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState, Status } from "./ui.jsx";

const feelings = { 1: "Очень тяжело", 2: "Тяжело", 3: "Нормально", 4: "Хорошо", 5: "Отлично" };
const titleOf = (session) => session.workoutTitle ?? session.scheduledWorkout.workout.title;
const sessionColumns = { reps: "Повт.", distanceMeters: "Дист., м", durationSeconds: "Время, с" };
const setValue = (row, plan, previous, key) => row?.values?.[key] ?? plan[key] ?? previous?.[key];

function CompletedExercise({ item }) {
  const keys = exerciseMeasures(item.exercise.measurementType);
  return <Card className="sl-result-exercise">
    <ExercisePreview exercise={item.exercise} />
    <div className="sl-stack sl-compact">
      <div className="sl-row sl-between">
        <h3>{item.position}. {item.exercise.name}</h3>
        <Status tone={item.setResults.length ? "green" : "gray"}>
          {item.setResults.length ? `${item.setResults.length} / ${item.plannedSets} подх.` : "Пропущено"}
        </Status>
      </div>
      {item.setResults.length > 0 && <table className="sl-session-sets">
        <caption className="sl-visually-hidden">Результаты: {item.exercise.name}</caption>
        <thead><tr><th scope="col">№</th>
          {keys.map((key) => <th scope="col" key={key}>{sessionColumns[key] ?? measures[key].label}</th>)}
        </tr></thead>
        <tbody>{item.setResults.map((set) => <tr key={set.id}><th scope="row">{set.setNumber}</th>
          {keys.map((key) => <td key={key}>{set[key] == null ? "–" : formatNumber(set[key])}</td>)}
        </tr>)}</tbody>
      </table>}
      <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={item.exercise} /></details>
    </div>
  </Card>;
}

function SessionSets({ item, rows, previous, update, disabled, remove }) {
  const keys = exerciseMeasures(item.exercise.measurementType);
  const plans = Array.from({ length: item.plannedSets }, (_, index) => plannedSetAt(item, index));
  const showRest = plans.some(({ restSeconds }) => restSeconds != null);
  return <table className="sl-session-sets">
    <caption className="sl-visually-hidden">Подходы: {item.exercise.name}</caption>
    <thead><tr>
      <th scope="col">№</th>
      {keys.map((key) => <th scope="col" key={key}>{sessionColumns[key] ?? measures[key].label}</th>)}
      {showRest && <th scope="col">Отдых, с</th>}
      <th scope="col">Готово</th>
      {remove && <th scope="col" className="sl-session-remove-col"><span className="sl-visually-hidden">Удаление</span></th>}
    </tr></thead>
    <tbody>{plans.map((plan, index) => {
      const number = index + 1;
      const last = previous?.find(({ setNumber }) => setNumber === number);
      const row = rows?.[number];
      return <tr key={number} data-completed={Boolean(row?.completed)}>
        <th scope="row">{number}</th>
        {keys.map((key) => {
          const { label, min, max, step, required } = measures[key];
          return <td key={key}><input type="number" aria-label={`Подход ${number}: ${label}`}
            disabled={disabled}
            min={row?.completed ? min : undefined} max={row?.completed ? max : undefined}
            step={row?.completed ? step : "any"} required={row?.completed && required}
            value={setValue(row, plan, last, key) ?? ""}
            title={plan[key] != null ? "По плану" : last?.[key] != null ? "Из предыдущей тренировки" : undefined}
            onChange={(event) => update(number, { values: { ...row?.values, [key]: event.target.value } })} /></td>;
        })}
        {showRest && <td className="sl-muted">{plan.restSeconds ?? "–"}</td>}
        <td><input type="checkbox" aria-label={`Подход ${number} выполнен`} checked={Boolean(row?.completed)} disabled={disabled}
          onChange={(event) => update(number, { completed: event.target.checked })} /></td>
        {remove && <td><Button variant="quiet" aria-label={`Удалить подход ${number}`} disabled={disabled}
          onClick={() => remove(number)}>×</Button></td>}
      </tr>;
    })}</tbody>
  </table>;
}

function SessionForm({ initialSession }) {
  const navigate = useNavigate();
  const action = useAction();
  const [session, setSession] = useState(initialSession);
  const [feeling, setFeeling] = useState("3");
  const [comment, setComment] = useState("");
  const [results, setResults] = useState({});
  const [confirming, setConfirming] = useState(false);
  const [replacing, setReplacing] = useState(null);
  const [removingSet, setRemovingSet] = useState(null);
  const [editingExercise, setEditingExercise] = useState(null);
  const previousByExercise = new Map(session.previousSets?.map(({ exerciseId, sets }) => [exerciseId, sets]));
  const load = new Map();
  for (const item of session.sessionExercises) {
    const actual = Object.values(results[item.id] ?? {}).filter(({ completed }) => completed).length;
    for (const { muscleGroup } of item.exercise.muscleGroups) {
      const group = load.get(muscleGroup.id) ?? { ...muscleGroup, planned: 0, actual: 0 };
      group.planned += item.plannedSets;
      group.actual += actual;
      load.set(muscleGroup.id, group);
    }
  }
  function update(exerciseId, setNumber, change) {
    setResults((current) => ({
      ...current,
      [exerciseId]: { ...current[exerciseId], [setNumber]: { ...current[exerciseId]?.[setNumber], ...change } }
    }));
  }
  function changeExercise(item, operation, details = {}) {
    const changed = (row) => row?.completed || Object.keys(row?.values ?? {}).length > 0;
    const rows = results[item.id] ?? {};
    const losesResults = (operation === "replace" || operation === "remove") ? Object.values(rows).some(changed) :
      operation === "removeSet" && changed(rows[details.setNumber]);
    if (losesResults && !window.confirm(operation === "removeSet" ?
      "Удалить подход и его введённые значения?" : "Введённые значения этого упражнения будут удалены. Продолжить?")) return;
    setEditingExercise(item.id);
    action.run(async () => {
      const next = await trainingRequest(`/sessions/${session.id}/exercises/${item.id}`, {
        method: "PATCH",
        body: { operation, exerciseId: item.exerciseId, plannedSets: item.plannedSets, ...details }
      });
      setResults((current) => {
        const updated = { ...current };
        if (operation === "replace" || operation === "remove") delete updated[item.id];
        if (operation === "removeSet") {
          updated[item.id] = Object.fromEntries(Object.entries(current[item.id] ?? {})
            .filter(([number]) => Number(number) !== details.setNumber)
            .map(([number, row]) => [Number(number) > details.setNumber ? Number(number) - 1 : number, row]));
        }
        return updated;
      });
      setSession(next);
      setReplacing(null);
      setRemovingSet(null);
    });
  }
  function finish(event) {
    event.preventDefault();
    setEditingExercise(null);
    action.run(async () => {
      const exercises = session.sessionExercises.map((item) => {
        const previous = previousByExercise.get(item.exerciseId);
        const keys = exerciseMeasures(item.exercise.measurementType);
        const sets = Object.entries(results[item.id] ?? {}).filter(([, row]) => row.completed).map(([number, row]) => {
          const setNumber = Number(number);
          const planned = plannedSetAt(item, setNumber - 1);
          const last = previous?.find((set) => set.setNumber === setNumber);
          return { setNumber, ...Object.fromEntries(keys.map((key) => [key, optionalNumber(setValue(row, planned, last, key))])) };
        });
        return { id: item.id, sets };
      });
      await trainingRequest(`/sessions/${session.id}/finish`, { method: "POST", body: { exercises, feeling: Number(feeling), comment } });
      navigate(`/dashboard/history/${session.id}`, { replace: true });
    });
  }
  function cancel() {
    setEditingExercise(null);
    action.run(async () => {
      await trainingRequest(`/sessions/${session.id}/cancel`, { method: "POST" });
      navigate("/dashboard/calendar", { replace: true });
    });
  }
  return <form className="sl-form" onSubmit={finish}>
    <p className="sl-muted">Проверьте значения и отметьте выполненные подходы.</p>
    <Card className="sl-stack sl-compact">
      <h2>Карта нагрузки тренировки</h2>
      <MuscleLoadMap groups={[...load.values()]} />
      <SessionWeekRecommendations />
    </Card>
    {session.sessionExercises.map((item) => <Card key={item.id} className="sl-stack sl-compact">
      <div className="sl-session-exercise-header"><h2>{item.position}. {item.exercise.name}</h2>
        <div className="sl-row"><Status>{item.plannedSets} подх.</Status>
          <SessionExerciseMenu name={item.exercise.name} disabled={action.busy} canRemove={session.sessionExercises.length > 1}
            canAddSet={item.plannedSets < 20} canRemoveSet={item.plannedSets > 1}
            onReplace={() => { setReplacing(item.id); setRemovingSet(null); }}
            onRemove={() => changeExercise(item, "remove")}
            onAddSet={() => changeExercise(item, "addSet")}
            onRemoveSet={() => { setRemovingSet(item.id); setReplacing(null); }} />
        </div></div>
      <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={item.exercise} /></details>
      <SessionSets item={item} rows={results[item.id]} previous={previousByExercise.get(item.exerciseId)}
        disabled={action.busy} update={(number, change) => update(item.id, number, change)}
        remove={removingSet === item.id ? (setNumber) => changeExercise(item, "removeSet", { setNumber }) : undefined} />
      {removingSet === item.id && <div><Button variant="quiet" onClick={() => setRemovingSet(null)}>Готово</Button></div>}
      {replacing === item.id && <SessionExerciseReplacement exercise={item.exercise} busy={action.busy}
        onClose={() => setReplacing(null)} onReplace={(replacementId, equipmentKeys) =>
          changeExercise(item, "replace", { replacementId, equipmentKeys })} />}
      {editingExercise === item.id && <ErrorMessage message={action.error} />}
    </Card>)}
    <Card className="sl-form">
      <h2>Итоги тренировки</h2>
      <Field label="Самочувствие"><Options options={feelings} value={feeling} onChange={(event) => setFeeling(event.target.value)} /></Field>
      <Field label="Комментарий"><textarea value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} /></Field>
      {!editingExercise && <ErrorMessage message={action.error} />}
      {confirming ? <div className="sl-stack sl-compact">
        <p>Отменить тренировку? Введённые результаты будут потеряны.</p>
        <div className="sl-row"><Button variant="danger" disabled={action.busy} onClick={cancel}>Да, отменить тренировку</Button>
          <Button variant="quiet" onClick={() => setConfirming(false)}>Продолжить заполнение</Button></div>
      </div> : <div className="sl-actions">
        <Button variant="danger" disabled={action.busy} onClick={() => setConfirming(true)}>Отменить тренировку</Button>
        <Button type="submit" disabled={action.busy}>Завершить тренировку</Button>
      </div>}
    </Card>
  </form>;
}

export function SessionPage({ readOnly = false }) {
  const navigate = useNavigate();
  const { sessionId } = useParams();
  const query = useQuery(`/sessions/${sessionId}`);
  const session = query.data;
  return <div className="sl-stack">
    <PageHeader title={session ? titleOf(session) : "Тренировка"} description={session ? formatMoment(session.startedAt) : undefined} />
    <QueryState query={query} />
    {session?.status === "in_progress" && (readOnly ? (
      <Empty title="Тренировка ещё выполняется"><Button to={`/dashboard/calendar/session/${session.id}`}>Продолжить</Button></Empty>
    ) : <SessionForm initialSession={session} key={session.id} />)}
    {session?.status === "cancelled" && <Empty title="Тренировка отменена"><Button to="/dashboard/calendar">В календарь</Button></Empty>}
    {session?.status === "completed" && <>
      <Card className="sl-stack sl-compact">
        <div className="sl-row sl-between"><h2>Результаты тренировки</h2><Status>Выполнено</Status></div>
        <p>Завершено <strong><time dateTime={session.endedAt}>{formatMoment(session.endedAt)}</time></strong></p>
        <p className="sl-muted">{formatDuration(Math.max(0, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000)))}
          {" · "}{session.sessionExercises.reduce((total, item) => total + item.setResults.length, 0)} подх.</p>
        {session.feeling && <p>Самочувствие · {feelings[session.feeling]}</p>}
        {session.comment && <p>{session.comment}</p>}
      </Card>
      <Card className="sl-stack sl-compact">
        <h2>Подходы по группам мышц</h2>
        <SessionMuscleLoad groups={session.muscleLoad} />
        {Boolean(session.muscleLoad?.length) && <p className="sl-muted">Один подход может учитываться в нескольких группах.</p>}
      </Card>
      <h2 className="sl-section-title">Упражнения</h2>
      {session.sessionExercises.map((item) => <CompletedExercise key={item.id} item={item} />)}
      <div className="sl-row"><Button to="/dashboard/history" variant="secondary">К истории тренировок</Button>
        <DeleteHistoryWorkout id={session.id} title={titleOf(session)}
          onDelete={() => navigate("/dashboard/history", { replace: true })} /></div>
    </>}
  </div>;
}
