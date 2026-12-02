import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { formatMoment, formatNumber, optionalNumber } from "./values.js";
import { ExerciseNumbers, exerciseMeasures, ExerciseTechnique, measures, plannedSetAt } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState, Status } from "./ui.jsx";

const feelings = { 1: "Очень тяжело", 2: "Тяжело", 3: "Нормально", 4: "Хорошо", 5: "Отлично" };
const titleOf = (session) => session.workoutTitle ?? session.scheduledWorkout.workout.title;

function SessionForm({ session }) {
  const navigate = useNavigate();
  const action = useAction();
  const [feeling, setFeeling] = useState("3");
  const [comment, setComment] = useState("");
  const [results, setResults] = useState({});
  const [confirming, setConfirming] = useState(false);
  function toggle(exercise, setNumber, checked) {
    const current = results[exercise.id] ?? {};
    if (!checked) {
      const { [setNumber]: removed, ...other } = current;
      setResults({ ...results, [exercise.id]: other });
      return;
    }
    const planned = plannedSetAt(exercise, setNumber - 1);
    const values = Object.fromEntries(exerciseMeasures(exercise.exercise.measurementType).map((key) => [key, planned[key] ?? ""]));
    setResults({ ...results, [exercise.id]: { ...current, [setNumber]: values } });
  }
  function change(exerciseId, setNumber, key, value) {
    setResults((current) => ({
      ...current,
      [exerciseId]: { ...current[exerciseId], [setNumber]: { ...current[exerciseId][setNumber], [key]: value } }
    }));
  }
  function finish(event) {
    event.preventDefault();
    action.run(async () => {
      const exercises = session.sessionExercises.map(({ id }) => ({
        id,
        sets: Object.entries(results[id] ?? {}).map(([setNumber, values]) => ({
          setNumber: Number(setNumber),
          ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, optionalNumber(value)]))
        }))
      }));
      await trainingRequest(`/sessions/${session.id}/finish`, { method: "POST", body: { exercises, feeling: Number(feeling), comment } });
      navigate(`/dashboard/history/${session.id}`, { replace: true });
    });
  }
  function cancel() {
    action.run(async () => {
      await trainingRequest(`/sessions/${session.id}/cancel`, { method: "POST" });
      navigate("/dashboard/calendar", { replace: true });
    });
  }
  return <form className="sl-form" onSubmit={finish}>
    {session.sessionExercises.map((item) => <Card key={item.id} className="sl-stack">
      <div className="sl-row sl-between"><h2>{item.position}. {item.exercise.name}</h2>
        <Status>{item.plannedSets} подх.</Status></div>
      <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={item.exercise} /></details>
      {Array.from({ length: item.plannedSets }, (_, index) => {
        const setNumber = index + 1;
        const values = results[item.id]?.[setNumber];
        const keys = exerciseMeasures(item.exercise.measurementType);
        const planned = plannedSetAt(item, index);
        const summary = [...keys, "restSeconds"].filter((key) => planned[key] != null)
          .map((key) => `${measures[key].label} ${formatNumber(planned[key])}`).join(" · ");
        return <fieldset className="sl-fieldset" key={setNumber}><legend>Подход {setNumber}</legend>
          <div className="sl-row sl-between">
            <label className="sl-check"><input type="checkbox" checked={Boolean(values)}
              onChange={(event) => toggle(item, setNumber, event.target.checked)} />Выполнен</label>
            {summary && <span className="sl-muted">План · {summary}</span>}
          </div>
          {values && <div className="sl-fields">
            <ExerciseNumbers keys={keys} values={values} change={(key, value) => change(item.id, setNumber, key, value)} />
          </div>}
        </fieldset>;
      })}
    </Card>)}
    <Card className="sl-form">
      <h2>Итоги тренировки</h2>
      <Field label="Самочувствие"><Options options={feelings} value={feeling} onChange={(event) => setFeeling(event.target.value)} /></Field>
      <Field label="Комментарий"><textarea value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} /></Field>
      <ErrorMessage message={action.error} />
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
  const { sessionId } = useParams();
  const query = useQuery(`/sessions/${sessionId}`);
  const session = query.data;
  return <div className="sl-stack">
    <PageHeader title={session ? titleOf(session) : "Тренировка"} description={session ? formatMoment(session.startedAt) : undefined} />
    <QueryState query={query} />
    {session?.status === "in_progress" && (readOnly ? (
      <Empty title="Тренировка ещё выполняется"><Button to={`/dashboard/calendar/session/${session.id}`}>Продолжить</Button></Empty>
    ) : <SessionForm session={session} key={session.id} />)}
    {session?.status === "cancelled" && <Empty title="Тренировка отменена"><Button to="/dashboard/calendar">В календарь</Button></Empty>}
    {session?.status === "completed" && <>
      <Card className="sl-stack sl-compact">
        <div className="sl-row sl-between"><h2>Результаты тренировки</h2><Status>Выполнено</Status></div>
        <p className="sl-muted">Завершено {formatMoment(session.endedAt)}</p>
        {session.feeling && <p>Самочувствие · {feelings[session.feeling]}</p>}
        {session.comment && <p>{session.comment}</p>}
      </Card>
      {session.sessionExercises.map((item) => <Card className="sl-stack sl-compact" key={item.id}>
        <h3>{item.position}. {item.exercise.name}</h3>
        {!item.setResults.length ? <p className="sl-muted">Пропущено</p> : <ul className="sl-list">{item.setResults.map((set) => (
          <li key={set.id}><strong>Подход {set.setNumber}</strong>{exerciseMeasures(item.exercise.measurementType).map((key) => (
            set[key] != null && <span key={key}> · {measures[key].label} {formatNumber(set[key])}</span>
          ))}</li>
        ))}</ul>}
      </Card>)}
      <div><Button to="/dashboard/history" variant="secondary">К истории тренировок</Button></div>
    </>}
  </div>;
}
