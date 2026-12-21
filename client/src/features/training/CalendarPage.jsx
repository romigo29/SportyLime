import { useState } from "react";
import { Modal, useConfirm } from "../../components/Modal.jsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { changeDay, dateTimeInput, formatDate, formatMoment, localDate, periodQuery } from "./values.js";
import { ExerciseTechnique, PlannedExerciseNumbers } from "./fields.jsx";
import { GoogleCalendarReminders } from "./GoogleCalendarReminders.jsx";
import { Button, Card, Empty, ErrorMessage, Field, PageHeader, QueryState, Status } from "./ui.jsx";

const weekDays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const startOfMonth = (day) => `${day.slice(0, 7)}-01`;
const nextMonth = (day, offset) => {
  const date = new Date(`${day}T12:00`);
  date.setMonth(date.getMonth() + offset, 1);
  return localDate(date);
};

function getStatus(item) {
  if (item.cancelledAt || item.session?.status === "cancelled") return ["Отменено", "gray"];
  if (item.session?.status === "completed") return ["Выполнено", "green"];
  if (item.session?.status === "in_progress") return ["В процессе", "orange"];
  return ["Запланировано", "green"];
}

function ScheduleForm({ workouts, selected, day, edit, afterSave, onResult }) {
  const [workoutId, setWorkout] = useState(selected ?? "");
  const [when, setWhen] = useState(edit ? dateTimeInput(edit.scheduledAt) : `${day}T18:00`);
  const action = useAction();
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      let scheduledAt;
      try {
        scheduledAt = new Date(when).toISOString();
        await trainingRequest(edit ? `/schedule/${edit.id}` : "/schedule", {
          method: edit ? "PATCH" : "POST", body: edit ? { scheduledAt } : { workoutId, scheduledAt }
        });
      } catch (error) {
        if (edit) throw error;
        onResult({ title: "Не удалось запланировать тренировку", message: error.message });
        return;
      }
      if (!edit) onResult({ title: "Тренировка запланирована", message: `Занятие успешно добавлено в календарь на ${formatMoment(scheduledAt)}.` });
      afterSave(localDate(scheduledAt));
    });
  }
  return <form className="sl-form" onSubmit={submit}>
    {!edit && <Field label="Тренировка"><select required value={workoutId} onChange={(event) => setWorkout(event.target.value)}>
      <option value="">Выберите тренировку</option>
      {workouts.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
    </select></Field>}
    <Field label={edit ? "Новая дата и время" : "Дата и время"} type="datetime-local" required value={when} onChange={(event) => setWhen(event.target.value)} />
    <ErrorMessage message={action.error} />
    <div><Button type="submit" disabled={action.busy}>{edit ? "Сохранить перенос" : "Назначить занятие"}</Button></div>
  </form>;
}

function CalendarItem({ item, open, afterChange }) {
  const navigate = useNavigate();
  const showConfirmation = useConfirm();
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const [status, tone] = getStatus(item);
  const planned = !item.cancelledAt && !item.session;
  function start() {
    action.run(async () => {
      const session = await trainingRequest(`/schedule/${item.id}/start`, { method: "POST" });
      navigate(`/dashboard/calendar/session/${session.id}`);
    });
  }
  function cancel() {
    showConfirmation({
      title: "Отменить занятие?",
      message: item.workout.title,
      label: "Отменить занятие",
      onConfirm: () => action.run(async () => {
        await trainingRequest(`/schedule/${item.id}`, { method: "DELETE" });
        afterChange();
      })
    });
  }
  return <Card className="sl-stack sl-compact">
    <div className="sl-row sl-between"><h3>{item.workout.title}</h3><Status tone={tone}>{status}</Status></div>
    <p className="sl-muted">{formatMoment(item.scheduledAt)}</p>
    {item.googleCalendarSyncError ? <div><Status tone="orange">Google Календарь: требуется синхронизация</Status>
      <p className="sl-muted">{item.googleCalendarSyncError}</p></div> : item.googleCalendarEventId && <div><Status>В Google Календаре</Status></div>}
    {planned && <>
      <details open={open || undefined}><summary>План и техника выполнения</summary>
        <ul className="sl-list">{item.workout.workoutExercises.map((row) => <li key={row.id}>
          <details><summary>{row.exercise.name} · {row.plannedSets} подх.<PlannedExerciseNumbers row={row} /></summary><ExerciseTechnique exercise={row.exercise} /></details>
        </li>)}</ul>
      </details>
      <ErrorMessage message={action.error} />
      <div className="sl-row">
        <Button disabled={action.busy} onClick={start}>Начать тренировку</Button>
        <Button variant="secondary" onClick={() => setEditing((value) => !value)}>{editing ? "Закрыть перенос" : "Перенести"}</Button>
        <Button variant="danger" disabled={action.busy} onClick={cancel}>Отменить занятие</Button>
      </div>
      {editing && <ScheduleForm edit={item} afterSave={(day) => { setEditing(false); afterChange(day); }} />}
    </>}
    {item.session?.status === "in_progress" && <div><Button to={`/dashboard/calendar/session/${item.session.id}`}>Продолжить тренировку</Button></div>}
    {item.session?.status === "completed" && <div><Button variant="secondary" to={`/dashboard/history/${item.session.id}`}>Посмотреть результат</Button></div>}
  </Card>;
}

export function CalendarPage() {
  const [params] = useSearchParams();
  const today = localDate();
  const initial = params.get("date");
  const validInitial = initial && /^\d{4}-\d{2}-\d{2}$/.test(initial) && !Number.isNaN(new Date(`${initial}T12:00`).getTime());
  const [day, setDay] = useState(validInitial ? initial : today);
  const [month, setMonth] = useState(startOfMonth(day));
  const [result, setResult] = useState(null);
  const [scheduleRevision, setScheduleRevision] = useState(0);
  const start = changeDay(month, -((new Date(`${month}T12:00`).getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, index) => changeDay(start, index));
  const schedule = useQuery(`/schedule?${periodQuery(start, cells.at(-1))}`);
  const workouts = useQuery("/workouts");
  const grouped = new Map();
  for (const item of schedule.data ?? []) {
    const date = localDate(item.scheduledAt);
    grouped.set(date, [...(grouped.get(date) ?? []), item]);
  }
  function select(date) {
    setDay(date);
    setMonth(startOfMonth(date));
  }
  function afterChange(date) {
    if (date) select(date);
    schedule.reload();
    setScheduleRevision((value) => value + 1);
  }
  return <div className="sl-stack">
    <PageHeader title="Календарь" />
    <div className="sl-calendar-layout">
      <Card className="sl-stack">
        <div className="sl-row sl-between"><h2 className="sl-month">{formatDate(month, { month: "long", year: "numeric" })}</h2>
          <div className="sl-row">
            <Button aria-label="Предыдущий месяц" variant="quiet" onClick={() => select(nextMonth(month, -1))}>←</Button>
            <Button variant="quiet" onClick={() => select(today)}>Сегодня</Button>
            <Button aria-label="Следующий месяц" variant="quiet" onClick={() => select(nextMonth(month, 1))}>→</Button>
          </div>
        </div>
        <div className="sl-calendar">
          {weekDays.map((label) => <span key={label} className="sl-calendar-weekday">{label}</span>)}
          {cells.map((date) => {
            const count = (grouped.get(date) ?? []).filter((item) => !item.cancelledAt && item.session?.status !== "cancelled").length;
            return <button type="button" className={date.slice(0, 7) !== month.slice(0, 7) ? "sl-outside-month" : ""}
              key={date} aria-pressed={date === day} aria-current={date === today ? "date" : undefined}
              aria-label={`${formatDate(date)}${count ? `, занятий: ${count}` : ""}`} onClick={() => select(date)}>
              {Number(date.slice(-2))}{count > 0 && <small aria-hidden="true">{count}</small>}
            </button>;
          })}
        </div>
        <QueryState query={schedule} />
      </Card>
      <Card className="sl-stack sl-tint">
        <h2>Запланировать занятие</h2>
        <QueryState query={workouts} />
        {workouts.data && (workouts.data.length ? <ScheduleForm key={day} day={day} workouts={workouts.data}
          selected={params.get("plan")} afterSave={afterChange} onResult={setResult} /> : <>
          <p>Добавьте программу, чтобы назначить занятие.</p>
          <div><Button to="/dashboard/workouts">К тренировкам</Button></div>
        </>)}
      </Card>
    </div>
    <h2 className="sl-section-title">Занятия на {formatDate(day)}</h2>
    {schedule.data && ((grouped.get(day) ?? []).length ? (grouped.get(day) ?? []).map((item) => (
      <CalendarItem key={item.id} item={item} open={params.get("workout") === item.id} afterChange={afterChange} />
    )) : <Empty title="На этот день занятий нет" />)}
    <GoogleCalendarReminders day={day} workouts={workouts.data ?? []} selectedWorkout={params.get("plan")}
      selectDay={select} onResult={setResult} revision={scheduleRevision} onSync={schedule.reload} />
    {result && <Modal title={result.title} message={result.message} dismiss={() => setResult(null)} />}
  </div>;
}
