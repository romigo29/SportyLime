import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { exerciseMeasures, levels, primaryGoals } from "./fields.jsx";
import { Button, Card, Empty, ErrorMessage, Field, PageHeader, QueryState } from "./ui.jsx";
import { changeDay, formatDate, localDate, optionalNumber, periodQuery } from "./values.js";
import { newRow, WorkoutSets } from "./WorkoutsPage.jsx";

const weekdays = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const shortDate = (date) => formatDate(date, { day: "numeric", month: "short" });

function nextMonday() {
  const today = new Date();
  return changeDay(localDate(today), (8 - today.getDay()) % 7 || 7);
}

function fromTemplate(template, byId, day) {
  return {
    day, time: "18:00", title: template.title, minutes: template.minutes,
    rows: template.exercises.filter(({ exerciseId }) => byId.has(exerciseId)).map(({ exerciseId, sets }) => ({
      key: crypto.randomUUID(), exercise: byId.get(exerciseId),
      sets: sets.map((set) => ({ ...set, key: crypto.randomUUID() }))
    }))
  };
}

function initialWeek(templates, catalog, count, targets) {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const remaining = new Set(targets);
  const unused = [...templates];
  return templates.length ? Array.from({ length: count }, (_, index) => {
    if (!unused.length) unused.push(...templates);
    const coverage = ({ exercises }) => new Set(exercises.flatMap(({ exerciseId }) => (
      byId.get(exerciseId)?.muscleGroups ?? []
    )).map(({ muscleGroupId }) => muscleGroupId).filter((id) => remaining.has(id)));
    const best = unused.reduce((first, candidate) => coverage(candidate).size > coverage(first).size ? candidate : first);
    unused.splice(unused.indexOf(best), 1);
    coverage(best).forEach((id) => remaining.delete(id));
    return fromTemplate(best, byId, Math.floor(index * 7 / count));
  }) : [];
}

function SessionEditor({ session, days, occupied, catalog, templates, targets, change, remove }) {
  const [picked, setPicked] = useState("");
  const [templateKey, setTemplateKey] = useState("");
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const replaceRows = (rows) => change({ ...session, rows, minutes: undefined });
  const rowFor = (id) => newRow(byId.get(id), templates, []);
  const ordered = [...catalog].sort((a, b) => Number(b.muscleGroups.some(({ muscleGroupId }) => targets.includes(muscleGroupId))) -
    Number(a.muscleGroups.some(({ muscleGroupId }) => targets.includes(muscleGroupId))));
  return <Card className="sl-stack">
    <div className="sl-row sl-between">
      <div><h2>{weekdays[session.day]} · {shortDate(days[session.day])}</h2>
        {session.minutes && <p className="sl-muted">По шаблону ≈ {session.minutes} мин</p>}
      </div>
      <Button variant="quiet" onClick={remove}>Убрать занятие</Button>
    </div>
    <div className="sl-fields">
      <Field label="Название занятия" required maxLength={150} value={session.title}
        onChange={(event) => change({ ...session, title: event.target.value })} />
      <Field label="День занятия"><select value={session.day} onChange={(event) => change({ ...session, day: Number(event.target.value) })}>
        {days.map((day, index) => <option key={day} value={index}>
          {weekdays[index]} · {shortDate(day)}
          {occupied.includes(index) && index !== session.day ? " · обмен занятиями" : ""}
        </option>)}
      </select></Field>
      <Field label="Время занятия" type="time" required value={session.time}
        onChange={(event) => change({ ...session, time: event.target.value })} />
    </div>
    {templates.length > 0 && <div className="sl-row sl-week-add">
      <Field label="Шаблон занятия"><select value={templateKey} onChange={(event) => setTemplateKey(event.target.value)}>
        <option value="">Выберите шаблон</option>
        {templates.map((item) => <option key={item.key} value={item.key}>{item.title} · {item.minutes} мин</option>)}
      </select></Field>
      <Button variant="secondary" disabled={!templateKey} onClick={() => {
        const next = fromTemplate(templates.find((item) => item.key === templateKey), byId, session.day);
        change({ ...next, time: session.time });
        setTemplateKey("");
      }}>Применить шаблон</Button>
    </div>}
    {session.rows.map((row, index) => <details className="sl-week-exercise" key={row.key}>
      <summary>{index + 1}. {row.exercise.name} · {row.sets.length} подх.</summary>
      <div className="sl-stack sl-compact">
        <div className="sl-exercise-set-preview"><ExercisePreview exercise={row.exercise} /></div>
        <WorkoutSets exercise={row.exercise} sets={row.sets}
          update={(operation) => replaceRows(session.rows.map((item) => item.key === row.key ?
            { ...item, sets: operation(item.sets) } : item))} />
        <div className="sl-row sl-week-add">
          <Field label={`Заменить: ${row.exercise.name}`}><select value="" onChange={(event) => {
            const replacement = rowFor(event.target.value);
            replaceRows(session.rows.map((item) => item.key === row.key ? replacement : item));
          }}>
            <option value="" disabled>Выберите замену</option>
            {ordered.filter(({ id }) => row.exercise.id !== id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></Field>
          <Button variant="quiet" onClick={() => replaceRows(session.rows.filter((item) => item.key !== row.key))}>Убрать упражнение</Button>
        </div>
      </div>
    </details>)}
    <div className="sl-row sl-week-add">
      <Field label="Упражнение из каталога"><select value={picked} onChange={(event) => setPicked(event.target.value)}>
        <option value="">Выберите упражнение</option>
        {ordered.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>
      <Button variant="secondary" disabled={!picked || session.rows.length >= 30} onClick={() => {
        replaceRows([...session.rows, rowFor(picked)]);
        setPicked("");
      }}>Добавить упражнение</Button>
    </div>
  </Card>;
}

function WeekBuilder({ templates, catalog, profile }) {
  const navigate = useNavigate();
  const action = useAction();
  const [start, setStart] = useState(nextMonday);
  const [selected, setSelected] = useState(0);
  const targets = profile?.targetMuscleGroupIds ?? [];
  const [sessions, setSessions] = useState(() => initialWeek(
    templates, catalog.exercises, profile?.preferredSessionsPerWeek ?? 3, targets
  ));
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(start) && new Date(`${start}T12:00`).getDay() === 1;
  const days = validStart ? weekdays.map((_, index) => changeDay(start, index)) : null;
  const schedule = useQuery(days ? `/schedule?${periodQuery(days[0], days[6])}` : null);
  const active = sessions.find(({ day }) => day === selected);
  const planned = days ? sessions.map((session) => ({
    ...session, date: new Date(`${days[session.day]}T${session.time}`)
  })) : [];
  const canSave = planned.length > 0 && planned.every(({ rows, title, date }) => rows.length && title.trim() && date > new Date());
  const muscleCounts = new Map();
  for (const { rows } of sessions) {
    for (const { exercise, sets } of rows) {
      for (const { muscleGroupId } of exercise.muscleGroups) {
        muscleCounts.set(muscleGroupId, (muscleCounts.get(muscleGroupId) ?? 0) + sets.length);
      }
    }
  }
  const groups = catalog.muscleGroups.filter(({ id }) => targets.includes(id) || muscleCounts.has(id));
  const maxSets = Math.max(1, ...muscleCounts.values());
  function submit(event) {
    event.preventDefault();
    if (!canSave) return;
    action.run(async () => {
      const saved = await trainingRequest("/workouts/week", { method: "POST", body: { sessions: planned.map(({ title, rows, date }) => ({
        title, scheduledAt: date.toISOString(), exercises: rows.map(({ exercise, sets }) => ({
          exerciseId: exercise.id,
          sets: sets.map((set) => Object.fromEntries([...exerciseMeasures(exercise.measurementType), "restSeconds"]
            .map((key) => [key, optionalNumber(set[key])])))
        }))
      })) } });
      const firstDay = [...saved].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0].scheduledAt;
      navigate(`/dashboard/calendar?date=${localDate(firstDay)}`);
    });
  }
  return <form className="sl-form" onSubmit={submit} onInvalidCapture={(event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }}>
    <Card className="sl-stack sl-compact">
      <div className="sl-fields">
        <Field label="Начало недели (понедельник)" type="date" required value={start}
          onChange={(event) => setStart(event.target.value)} />
        <div><strong>{sessions.length} из {profile?.preferredSessionsPerWeek ?? 3} занятий</strong>
          <p className="sl-muted">{primaryGoals[profile?.primaryGoal ?? "fitness"]} · {levels[profile?.experienceLevel ?? "beginner"]} · до {profile?.preferredDurationMinutes ?? 45} мин</p>
        </div>
      </div>
      {!validStart && <p className="sl-muted">Выберите понедельник, чтобы открыть неделю.</p>}
      {!templates.length && <p className="sl-muted">Для настроек профиля нет готовых шаблонов. Вы можете собрать занятие вручную.</p>}
    </Card>
    {days && <>
      <QueryState query={schedule} />
      <div className="sl-week-grid" aria-label="Дни недели" role="group">
        {days.map((day, index) => {
          const item = sessions.find((session) => session.day === index);
          const count = (schedule.data ?? []).filter((entry) => !entry.cancelledAt && entry.session?.status !== "cancelled" &&
            localDate(entry.scheduledAt) === day).length;
          return <button key={day} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
            <strong>{weekdays[index]}</strong><span>{shortDate(day)}</span>
            <span>{item ? item.title : "Свободный день"}</span>
            {count > 0 && <small>В календаре: {count}</small>}
          </button>;
        })}
      </div>
      {active ? <SessionEditor key={active.day} session={active} days={days} catalog={catalog.exercises}
        occupied={sessions.map(({ day }) => day)} templates={templates} targets={targets}
        change={(next) => {
          setSessions((current) => current.map((item) => {
            if (item.day === active.day) return next;
            return item.day === next.day ? { ...item, day: active.day } : item;
          }));
          setSelected(next.day);
        }} remove={() => setSessions((current) => current.filter(({ day }) => day !== selected))} /> :
        <Empty title={`Свободный день · ${weekdays[selected].toLocaleLowerCase("ru")}`}>
          <Button variant="secondary" onClick={() => setSessions((current) => [...current, {
            day: selected, time: "18:00", title: "Тренировка", rows: []
          }])}>Добавить занятие</Button>
        </Empty>}
    </>}
    {groups.length > 0 && <Card className="sl-stack sl-compact">
      <h2>Подходы по группам мышц</h2>
      <p className="sl-muted">Один подход может учитываться в нескольких группах.</p>
      {groups.map(({ id, name }) => <div className="sl-week-muscles" key={id}>
        <label>{name}{targets.includes(id) && " · цель"} <strong>{muscleCounts.get(id) ?? 0}</strong></label>
        <progress value={muscleCounts.get(id) ?? 0} max={maxSets} aria-label={name} />
      </div>)}
    </Card>}
    <ErrorMessage message={action.error} />
    {days && planned.length > 0 && !canSave &&
      <p className="sl-muted">Для каждого занятия укажите название, будущее время и хотя бы одно упражнение.</p>}
    <div className="sl-row"><Button to="/dashboard/workouts" variant="secondary">К тренировкам</Button>
      <Button type="submit" disabled={!canSave || action.busy}>Сохранить неделю в календарь</Button></div>
  </form>;
}

export function WeekPlanPage() {
  const profile = useQuery("/profile");
  const templates = useQuery("/workouts/week");
  const catalog = useQuery("/catalog");
  return <div className="sl-stack">
    <PageHeader title="Конструктор недели" description="Выберите дни и упражнения, затем сохраните занятия в календарь." />
    <QueryState query={profile} /><QueryState query={templates} /><QueryState query={catalog} />
    {profile.data && templates.data && catalog.data &&
      <WeekBuilder profile={profile.data.profile} templates={templates.data} catalog={catalog.data} />}
  </div>;
}
