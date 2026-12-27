import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useConfirm } from "../../components/Modal.jsx";
import { useNavigate, useParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { formatDuration, formatMoment, formatNumber, optionalNumber } from "./values.js";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { DeleteHistoryWorkout } from "./DeleteHistoryWorkout.jsx";
import { exerciseMeasures, ExerciseTechnique, measures, plannedSetAt } from "./fields.jsx";
import { MuscleLoadMap } from "./MuscleLoadMap.jsx";
import { SessionMuscleLoad } from "./SessionMuscleLoad.jsx";
import { suggestNextSet } from "./next-set.js";
import { changeDraftExercise, clearSessionDraft, readSessionDraft, writeSessionDraft } from "./session-draft.js";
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

function SessionSets({ item, rows, previous, update, disabled, remove, feeling, rest, restTarget }) {
  const keys = exerciseMeasures(item.exercise.measurementType);
  const plans = Array.from({ length: item.plannedSets }, (_, index) => plannedSetAt(item, index));
  const showRest = plans.some(({ restSeconds }) => restSeconds != null);
  const next = plans.findIndex((_, index) => !rows?.[index + 1]?.completed) + 1;
  const previousSet = (number) => previous?.find(({ setNumber }) => setNumber === number);
  const lastPlan = plans[next - 2];
  const lastRow = rows?.[next - 1];
  const lastBaseline = previousSet(next - 1);
  const nextPlan = plans[next - 1];
  const nextBaseline = previousSet(next);
  const suggested = next > 0 && keys.includes("reps") && rows?.[next]?.values?.reps == null &&
    suggestNextSet({
      target: { reps: nextPlan.reps ?? nextBaseline?.reps, weight: setValue(rows?.[next], nextPlan, nextBaseline, "weight") },
      last: lastRow?.completed && {
        reps: setValue(lastRow, lastPlan, lastBaseline, "reps"),
        weight: setValue(lastRow, lastPlan, lastBaseline, "weight")
      },
      lastPlan: lastPlan && { reps: lastPlan.reps, weight: lastPlan.weight ?? lastBaseline?.weight },
      previous: lastBaseline, feeling, rest, restTarget, maxReps: measures.reps.max
    });
  return <>
  <table className="sl-session-sets">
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
          onChange={(event) => {
            const completed = event.target.checked;
            const values = completed ? Object.fromEntries(keys.map((key) => [key, setValue(row, plan, last, key) ?? ""])) : row?.values;
            update(number, { values, completed, completedAt: completed ? Date.now() : null });
          }} /></td>
        {remove && <td><Button variant="quiet" aria-label={`Удалить подход ${number}`} disabled={disabled}
          onClick={() => remove(number)}>×</Button></td>}
      </tr>;
    })}</tbody>
  </table>
  {suggested && <div className="sl-next-set">
    <div>
      <strong>Подход {next} · {nextPlan.reps ?? nextBaseline?.reps} → {suggested.reps} повт.</strong>
      <p className="sl-muted">{suggested.reason}</p>
    </div>
    <Button variant="secondary" disabled={disabled}
      onClick={() => update(next, { values: { ...rows?.[next]?.values, reps: String(suggested.reps) } })}>Применить</Button>
  </div>}
  </>;
}

function SessionForm({ initialSession }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const showConfirmation = useConfirm();
  const action = useAction();
  const [session, setSession] = useState(initialSession);
  const [draft, setDraft] = useState(() => readSessionDraft(localStorage, user.id, initialSession));
  const draftRef = useRef(draft);
  const [draftError, setDraftError] = useState("");
  const { feeling, comment, results } = draft;
  const [replacing, setReplacing] = useState(null);
  const [removingSet, setRemovingSet] = useState(null);
  const [editingExercise, setEditingExercise] = useState(null);
  const [selectedMuscle, setSelectedMuscle] = useState(null);
  const [now, setNow] = useState(Date.now);
  const previousByExercise = new Map(session.previousSets?.map(({ exerciseId, sets }) => [exerciseId, sets]));
  const load = new Map();
  let latestSet = null;
  for (const item of session.sessionExercises) {
    const completed = Object.entries(results[item.id] ?? {}).filter(([, row]) => row.completed);
    const actual = completed.length;
    for (const [number, row] of completed) {
      if (!latestSet || row.completedAt >= latestSet.at) {
        latestSet = { at: row.completedAt, plannedRest: plannedSetAt(item, Number(number) - 1).restSeconds };
      }
    }
    for (const { muscleGroup } of item.exercise.muscleGroups) {
      const group = load.get(muscleGroup.id) ?? { ...muscleGroup, planned: 0, actual: 0, exercises: [] };
      group.planned += item.plannedSets;
      group.actual += actual;
      group.exercises.push({ id: item.id, name: item.exercise.name, actual, remaining: item.plannedSets - actual });
      load.set(muscleGroup.id, group);
    }
  }
  const restStarted = latestSet?.at;
  const rest = restStarted == null ? null : Math.max(0, Math.floor((now - restStarted) / 1000));
  const restTarget = latestSet?.plannedRest ?? 60;
  const muscle = load.get(selectedMuscle);
  useEffect(() => {
    if (restStarted == null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [restStarted]);
  function saveDraft(changes, currentSession = session) {
    const updated = { ...draftRef.current, ...changes };
    draftRef.current = updated;
    setDraft(updated);
    try {
      writeSessionDraft(localStorage, user.id, currentSession, updated);
      setDraftError("");
    } catch {
      setDraftError("Не удалось сохранить черновик в браузере. Завершите тренировку перед выходом.");
    }
  }
  function discardDraft() {
    try {
      clearSessionDraft(localStorage, user.id, session.id);
    } catch {
      // A storage failure must not prevent navigating to the saved result.
    }
  }
  function update(exerciseId, setNumber, change) {
    if (change.completedAt != null) setNow(change.completedAt);
    const current = draftRef.current.results;
    saveDraft({ results: {
      ...current,
      [exerciseId]: { ...current[exerciseId], [setNumber]: { ...current[exerciseId]?.[setNumber], ...change } }
    } });
  }
  function changeExercise(item, operation, details = {}) {
    const changed = (row) => row?.completed || Object.keys(row?.values ?? {}).length > 0;
    const rows = results[item.id] ?? {};
    const losesResults = (operation === "replace" || operation === "remove") ? Object.values(rows).some(changed) :
      operation === "removeSet" && changed(rows[details.setNumber]);
    if (losesResults) {
      showConfirmation({
        title: operation === "removeSet" ? "Удалить подход?" : "Изменить упражнение?",
        message: operation === "removeSet" ? "Введённые значения этого подхода будут удалены." :
          "Введённые значения этого упражнения будут удалены.",
        label: operation === "removeSet" ? "Удалить подход" : "Продолжить",
        onConfirm: () => applyExerciseChange(item, operation, details)
      });
      return;
    }
    applyExerciseChange(item, operation, details);
  }
  function applyExerciseChange(item, operation, details) {
    setEditingExercise(item.id);
    action.run(async () => {
      const next = await trainingRequest(`/sessions/${session.id}/exercises/${item.id}`, {
        method: "PATCH",
        body: { operation, exerciseId: item.exerciseId, plannedSets: item.plannedSets, ...details }
      });
      saveDraft({ results: changeDraftExercise(draftRef.current.results, item.id, operation, details.setNumber) }, next);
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
      discardDraft();
      navigate(`/dashboard/history/${session.id}`, { replace: true });
    });
  }
  function cancel() {
    setEditingExercise(null);
    action.run(async () => {
      await trainingRequest(`/sessions/${session.id}/cancel`, { method: "POST" });
      discardDraft();
      navigate("/dashboard/calendar", { replace: true });
    });
  }
  return <form className="sl-form" onSubmit={finish}>
    <Card className="sl-row sl-between">
      <Field label="Самочувствие сейчас"><Options options={feelings} value={feeling} onChange={(event) => saveDraft({ feeling: event.target.value })} /></Field>
      <p className="sl-muted">{rest == null ? "Отметьте выполненный подход, чтобы начать отсчёт отдыха." :
        <>После последнего подхода <strong>{formatDuration(rest)}</strong> · ориентир {formatDuration(restTarget)}</>}</p>
    </Card>
    <Card className="sl-stack sl-compact">
      <h2>Карта нагрузки тренировки</h2>
      <MuscleLoadMap groups={[...load.values()]} selectedId={muscle?.id} onSelect={setSelectedMuscle} />
      {muscle && <section className="sl-session-muscle-detail" aria-live="polite">
        <h3>{muscle.name}</h3>
        <ul className="sl-load-comparison">
          {muscle.exercises.map(({ id, name, actual, remaining }) => <li key={id}><div>
            <strong>{name}</strong><span>Выполнено {actual} · осталось {remaining} подх.</span>
          </div></li>)}
        </ul>
      </section>}
    </Card>
    <div className="sl-session-timeline">
      {session.sessionExercises.map((item) => {
        const completed = Object.values(results[item.id] ?? {}).filter((row) => row.completed).length;
        const progress = Math.min(100, completed / item.plannedSets * 100);
        const state = completed === item.plannedSets ? "complete" : completed > 0 ? "active" : "pending";
        return <div className="sl-session-timeline-item" key={item.id}>
          <div className="sl-session-timeline-rail" data-state={state} role="progressbar"
            aria-label={`Прогресс: ${item.exercise.name}`} aria-valuemin={0} aria-valuemax={item.plannedSets}
            aria-valuenow={completed} aria-valuetext={`${completed} из ${item.plannedSets} подходов`}>
            <div className="sl-session-timeline-track" aria-hidden="true">
              <div className="sl-session-timeline-fill" style={{ height: `${progress}%` }} />
            </div>
            <span className="sl-session-timeline-marker" aria-hidden="true">{state === "complete" ? "✓" : ""}</span>
          </div>
          <Card className="sl-stack sl-compact">
            <div className="sl-session-exercise-header"><h2>{item.position}. {item.exercise.name}</h2>
              <div className="sl-row"><Status tone={completed ? "green" : "gray"}>{completed}/{item.plannedSets} подх.</Status>
                <SessionExerciseMenu name={item.exercise.name} disabled={action.busy} canRemove={session.sessionExercises.length > 1}
                  canAddSet={item.plannedSets < 20} canRemoveSet={item.plannedSets > 1}
                  onReplace={() => { setReplacing(item.id); setRemovingSet(null); }}
                  onRemove={() => changeExercise(item, "remove")}
                  onAddSet={() => changeExercise(item, "addSet")}
                  onRemoveSet={() => { setRemovingSet(item.id); setReplacing(null); }} />
              </div></div>
            <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={item.exercise} /></details>
            <SessionSets item={item} rows={results[item.id]} previous={previousByExercise.get(item.exerciseId)}
              feeling={feeling} rest={rest} restTarget={restTarget} disabled={action.busy} update={(number, change) => update(item.id, number, change)}
              remove={removingSet === item.id ? (setNumber) => changeExercise(item, "removeSet", { setNumber }) : undefined} />
            {removingSet === item.id && <div><Button variant="quiet" onClick={() => setRemovingSet(null)}>Готово</Button></div>}
            {replacing === item.id && <SessionExerciseReplacement exercise={item.exercise} busy={action.busy}
              onClose={() => setReplacing(null)} onReplace={(replacementId, equipmentKeys) =>
                changeExercise(item, "replace", { replacementId, equipmentKeys })} />}
            {editingExercise === item.id && <ErrorMessage message={action.error} />}
          </Card>
        </div>;
      })}
    </div>
    <Card className="sl-form">
      <h2>Итоги тренировки</h2>
      <Field label="Комментарий"><textarea value={comment} maxLength={2000} onChange={(event) => saveDraft({ comment: event.target.value })} /></Field>
      <ErrorMessage message={draftError} />
      {!editingExercise && <ErrorMessage message={action.error} />}
      <div className="sl-actions">
        <Button variant="danger" disabled={action.busy} onClick={() => showConfirmation({
          title: "Отменить тренировку?",
          message: "Введённые результаты будут потеряны.",
          label: "Отменить тренировку",
          onConfirm: cancel
        })}>Отменить тренировку</Button>
        <Button type="submit" disabled={action.busy}>Завершить тренировку</Button>
      </div>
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
