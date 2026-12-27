import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useConfirm } from "../../components/Modal.jsx";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { changeDay, formatDate, formatMoment, localDate, periodQuery } from "./values.js";
import { Button, Card, ErrorMessage, Field, QueryState } from "./ui.jsx";

const base = "/google-calendar";
const availabilityPath = (day) => base + "/availability?" + periodQuery(day, day);
const minute = 60_000;

function freeStarts(day, duration, leadTime, availability, editing) {
  const first = new Date(day + "T00:00").getTime();
  const last = new Date(changeDay(day, 1) + "T00:00").getTime();
  const occupied = [...availability.busy, ...availability.reminders.filter((item) => item.id !== editing?.id)]
    .map(({ start, end }) => [Date.parse(start), Date.parse(end)]);
  const starts = [];
  for (let start = first; start < last; start += 15 * minute) starts.push(start);
  const previous = Date.parse(editing?.start);
  if (previous >= first && previous < last && !starts.includes(previous)) starts.push(previous);
  const earliest = Date.now() + leadTime * minute;
  return starts.sort((left, right) => left - right).filter((start) => {
    const end = start + duration * minute;
    return start > earliest && end <= last && !occupied.some(([from, to]) => start < to && end > from);
  }).map((time) => new Date(time).toISOString());
}

function ReminderForm({ day, selectedWorkout, workouts, editing, dayAvailability, afterSave, onCancel, onResult }) {
  const [date, setDate] = useState(editing ? localDate(editing.start) : day);
  const [workoutId, setWorkoutId] = useState((editing?.workoutId ?? selectedWorkout) || "");
  const [start, setStart] = useState(editing ? new Date(editing.start).toISOString() : "");
  const initialDuration = editing ? (Date.parse(editing.end) - Date.parse(editing.start)) / minute : 60;
  const [durationMinutes, setDuration] = useState(Number.isInteger(initialDuration) && initialDuration >= 15 && initialDuration <= 240 ? initialDuration : 60);
  const [reminderMinutes, setReminder] = useState(editing?.reminderMinutes <= 120 ? editing.reminderMinutes : 15);
  const action = useAction();
  const attempt = useRef(null);
  const alternative = useQuery(date && date !== day ? availabilityPath(date) : null);
  const availability = date === day ? dayAvailability : alternative;
  const times = date && availability.data ? freeStarts(date, durationMinutes, reminderMinutes, availability.data, editing) : [];
  const selectedStart = times.includes(start) ? start : "";
  const selectedId = workouts.some((item) => item.id === workoutId) ? workoutId : "";
  const durations = [...new Set([15, 30, 45, 60, 75, 90, 120, durationMinutes])].sort((a, b) => a - b);

  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      const body = { workoutId: selectedId, start: selectedStart, durationMinutes, reminderMinutes };
      if (!editing) {
        const fingerprint = JSON.stringify(body);
        if (attempt.current?.fingerprint !== fingerprint) {
          attempt.current = { fingerprint, id: crypto.randomUUID().replaceAll("-", "") };
        }
        body.requestId = attempt.current.id;
      }
      try {
        await trainingRequest(base + "/reminders" + (editing ? "/" + editing.id : ""), {
          method: editing ? "PATCH" : "POST", body
        });
      } catch (error) {
        if (error.status === 409) availability.reload();
        if (editing) throw error;
        onResult({ title: "Не удалось добавить тренировку в Google Календарь", message: error.message });
        return;
      }
      attempt.current = null;
      setStart("");
      if (!editing) {
        onResult({ title: "Тренировка добавлена в Google Календарь",
          message: `Напоминание успешно создано на ${formatMoment(selectedStart)}.` });
      }
      afterSave(date);
    });
  }

  return <form className="sl-form" onSubmit={submit}>
    <Field label="Тренировка"><select required value={selectedId} onChange={(event) => setWorkoutId(event.target.value)}>
      <option value="">Выберите тренировку</option>
      {workouts.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></Field>
    <Field label="Дата" type="date" min={localDate()} required value={date} onChange={(event) => {
      setDate(event.target.value);
      setStart("");
    }} />
    <Field label="Длительность"><select value={durationMinutes} onChange={(event) => setDuration(Number(event.target.value))}>
      {durations.map((value) => <option key={value} value={value}>{value} мин</option>)}
    </select></Field>
    {date !== day && <QueryState query={availability} />}
    <Field label="Свободное время"><select required value={selectedStart} disabled={availability.loading || !times.length}
      onChange={(event) => setStart(event.target.value)}>
      <option value="">{availability.loading ? "Проверяем занятость…" : times.length ? "Выберите время" : "Нет доступных интервалов"}</option>
      {times.map((time) => <option key={time} value={time}>{formatDate(time, { hour: "2-digit", minute: "2-digit", timeZoneName: "shortOffset" })}</option>)}
    </select></Field>
    <Field label="Напомнить за (мин)" type="number" min="0" max="120" required
      value={reminderMinutes} onChange={(event) => setReminder(event.target.value === "" ? "" : Number(event.target.value))} />
    <ErrorMessage message={action.error} />
    <div className="sl-row">
      <Button type="submit" disabled={!selectedStart || !selectedId || availability.loading || action.busy}>
        {editing ? "Сохранить изменения" : "Создать напоминание"}
      </Button>
      <Button variant="secondary" disabled={action.busy} onClick={onCancel}>Отмена</Button>
    </div>
  </form>;
}

function RemindersForDay({ day, workouts, selectedWorkout, selectDay, onResult }) {
  const availability = useQuery(availabilityPath(day));
  const [form, setForm] = useState(null);
  const editing = form?.mode === "edit" ? form.item : null;
  const [notice, setNotice] = useState("");
  const confirm = useConfirm();
  const action = useAction();

  function remove(item) {
    confirm({
      title: "Удалить напоминание?", message: item.title, label: "Удалить",
      onConfirm: () => action.run(async () => {
        await trainingRequest(base + "/reminders/" + item.id, { method: "DELETE" });
        if (editing?.id === item.id) setForm(null);
        setNotice("Напоминание удалено");
        availability.reload();
      })
    });
  }

  return <>
    <div className="sl-row sl-between">
      <h3>Напоминания на {formatDate(day)}</h3>
      <Button variant="quiet" onClick={availability.reload}>Обновить</Button>
    </div>
    <QueryState query={availability} />
    <ErrorMessage message={action.error} />
    {notice && <p role="status">{notice}</p>}
    {availability.data && <>
      {availability.data.reminders.length ? <ul className="sl-list">
        {availability.data.reminders.map((item) => <li key={item.id}>
          <div className="sl-row sl-between">
            <div><strong>{item.title}</strong><p className="sl-muted">{formatMoment(item.start)} · за {item.reminderMinutes} мин</p></div>
            {item.scheduleId ? <p className="sl-muted">Связано с занятием в календаре</p> : <div className="sl-row">
              <Button variant="secondary" disabled={action.busy} onClick={() => setForm({ mode: "edit", item })}>Изменить</Button>
              <Button variant="danger" disabled={action.busy} onClick={() => remove(item)}>Удалить</Button>
            </div>}
          </div>
        </li>)}
      </ul> : <p className="sl-muted">На этот день напоминаний нет.</p>}
      {workouts.length > 0 && (form ? <>
        <h3>{editing ? "Изменить напоминание" : "Новое напоминание"}</h3>
        <ReminderForm key={editing?.id ?? "new"} day={day} editing={editing} workouts={workouts} dayAvailability={availability}
          selectedWorkout={selectedWorkout} onCancel={() => setForm(null)} onResult={onResult} afterSave={(date) => {
            setNotice(editing ? "Напоминание обновлено" : "");
            setForm(null);
            if (day === date) availability.reload();
            else selectDay(date);
          }} />
      </> : <div>
        <Button onClick={() => setForm({ mode: "create" })}>Создать напоминание</Button>
      </div>)}
    </>}
  </>;
}

export function GoogleCalendarReminders({ day, workouts, selectedWorkout, selectDay, onResult, revision, onSync }) {
  const connection = useQuery(base + "/connection");
  const action = useAction();
  const [params, setParams] = useSearchParams();
  const handled = useRef(false);
  const [denied, setDenied] = useState(false);
  const [summary, setSummary] = useState(null);
  const [syncRevision, setSyncRevision] = useState(0);

  useEffect(() => {
    const state = params.get("state");
    const code = params.get("code");
    if (handled.current || !state || (!code && !params.has("error"))) return;
    handled.current = true;
    const cleaned = new URLSearchParams(params);
    for (const key of ["state", "code", "error", "error_description", "error_uri", "scope", "authuser", "prompt", "hd"]) cleaned.delete(key);
    setParams(cleaned, { replace: true });
    if (!code) {
      setDenied(true);
      return;
    }
    action.run(async () => {
      await trainingRequest(base + "/connection", { method: "POST", body: { code, state } });
      connection.reload();
    });
  }, [params, setParams, action, connection]);

  return <Card>
    <details className="sl-google-calendar-widget" open>
      <summary><h2>Google Календарь</h2></summary>
      <div className="sl-stack">
        <QueryState query={connection} />
        <ErrorMessage message={denied ? "Подключение Google Календаря отменено" : action.error} />
        {connection.data && (connection.data.configured ? <>
          {connection.data.connected && !connection.loading && <label className="sl-row sl-google-calendar-autosync">
            <input type="checkbox" checked={connection.data.autoSync} disabled={action.busy}
              onChange={(event) => { const autoSync = event.target.checked; action.run(async () => {
                await trainingRequest(base + "/sync/settings", { method: "PATCH", body: { autoSync } });
                connection.reload();
              }); }} />
            Автоматическая синхронизация
          </label>}
          <div className="sl-row">
            <Button variant="secondary" disabled={action.busy} onClick={() => action.run(async () => {
              const { url } = await trainingRequest(base + "/authorize", { method: "POST" });
              window.location.assign(url);
            })}>{connection.data.connected ? "Переподключить Google Календарь" : "Подключить Google Календарь"}</Button>
            {connection.data.connected && <Button variant="quiet" disabled={action.busy} onClick={() => action.run(async () => {
              await trainingRequest(base + "/connection", { method: "DELETE" });
              connection.reload();
            })}>Отключить</Button>}
            {connection.data.connected && !connection.loading && <Button disabled={action.busy} onClick={() => action.run(async () => {
              setSummary(null);
              const result = await trainingRequest(base + "/sync", { method: "POST" });
              setSummary(result);
              setSyncRevision((value) => value + 1);
              onSync?.();
            })}>{action.busy ? "Выполняется…" : "Синхронизировать тренировки"}</Button>}
          </div>
          {connection.data.connected && !connection.loading && <>
            {summary && <div className="sl-stack sl-compact" role="status">
              <p><strong>Добавлено {summary.created} · обновлено {summary.updated} · без изменений {summary.unchanged} · удалено {summary.removed}</strong></p>
              {summary.failures.length > 0 && <><p>Не удалось синхронизировать {summary.failures.length} занятий:</p>
                <ul className="sl-list">{summary.failures.map((item) => <li key={item.id}><strong>{item.title}</strong><p className="sl-muted">{item.message}</p></li>)}</ul>
              </>}
            </div>}
            <RemindersForDay key={`${day}:${revision}:${syncRevision}`} day={day} workouts={workouts}
              selectedWorkout={selectedWorkout} selectDay={selectDay} onResult={onResult} />
          </>}
        </> : <p className="sl-muted">Подключение Google Календаря пока недоступно.</p>)}
      </div>
    </details>
  </Card>;
}
