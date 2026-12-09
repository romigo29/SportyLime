import { useState } from "react";
import { useConfirm } from "../../components/Modal.jsx";
import { useSearchParams } from "react-router-dom";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { GoalVisualization } from "./GoalVisualization.jsx";
import { formatDate, formatNumber, localDate, optionalNumber, zoneQuery } from "./values.js";
import { Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, ProgressBar, QueryState, Status } from "./ui.jsx";

const goalTypes = { weekly: "Тренировки в неделю", metric: "Показатель тела", exercise: "Результат упражнения" };
const states = {
  upcoming: ["Скоро", "gray"], active: ["В работе", "green"], achieved: ["Достигнута", "green"], expired: ["Срок истёк", "orange"]
};
const recordUnits = { reps: "повт.", weight_reps: "кг", reps_optional_weight: "повт.", duration: "с", distance_duration: "м" };

export function GoalCard({ goal, children }) {
  const [state, tone] = states[goal.state] ?? states.active;
  return <Card className="sl-stack sl-compact">
    <div className="sl-row sl-between"><h3>{goal.title}</h3><Status tone={tone}>{state}</Status></div>
    <p className="sl-muted">{goal.metricType?.name ?? goal.exercise?.name ?? goalTypes[goal.goalType]}
      {goal.targetDate && ` · до ${formatDate(goal.targetDate.slice(0, 10))}`}</p>
    <ProgressBar label={goal.title} value={goal.percent} />
    <p>{formatNumber(goal.actual)} / {formatNumber(goal.targetValue)} {goal.unit}</p>
    <GoalVisualization goal={goal} />
    {children}
  </Card>;
}

function GoalForm({ item, catalog, close, reload }) {
  const [form, setForm] = useState({
    title: item?.title ?? "", goalType: item?.goalType ?? "weekly",
    metricTypeId: item?.metricTypeId ?? "", exerciseId: item?.exerciseId ?? "",
    startValue: item?.startValue ?? "", targetValue: item?.targetValue ?? "",
    startDate: item?.startDate?.slice(0, 10) ?? localDate(), targetDate: item?.targetDate?.slice(0, 10) ?? ""
  });
  const action = useAction();
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const metrics = form.goalType === "metric";
  const exercises = form.goalType === "exercise";
  const chosen = catalog.exercises.find(({ id }) => id === form.exerciseId) ?? item?.exercise;
  const unit = metrics ? catalog.metricTypes.find(({ id }) => id === form.metricTypeId)?.unit : exercises ?
    recordUnits[chosen?.measurementType] : "трен.";
  const step = form.goalType === "weekly" || ["с", "повт."].includes(unit) ? "1" : "0.01";
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      await trainingRequest(item ? `/goals/${item.id}` : "/goals", {
        method: item ? "PUT" : "POST",
        body: {
          ...form, metricTypeId: metrics ? form.metricTypeId : null, exerciseId: exercises ? form.exerciseId : null,
          startValue: metrics ? optionalNumber(form.startValue) : null,
          targetValue: Number(form.targetValue), targetDate: form.targetDate || null
        }
      });
      reload();
      close();
    });
  }
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={submit}>
      <h2>{item ? "Редактирование цели" : "Новая цель"}</h2>
      <div className="sl-fields">
        <Field label="Название цели" required maxLength={150} value={form.title} onChange={change("title")} />
        <Field label="Тип цели"><Options options={goalTypes} value={form.goalType} onChange={change("goalType")} /></Field>
      </div>
      {metrics && <Field label="Показатель"><select required value={form.metricTypeId} onChange={change("metricTypeId")}>
        <option value="">Выберите показатель</option>
        {catalog.metricTypes.map((metric) => <option key={metric.id} value={metric.id}>{metric.name} · {metric.unit}</option>)}
      </select></Field>}
      {exercises && <Field label="Упражнение"><select required value={form.exerciseId} onChange={change("exerciseId")}>
        <option value="">Выберите упражнение</option>
        {item?.exercise && !catalog.exercises.some(({ id }) => id === item.exercise.id) && <option value={item.exercise.id}>{item.exercise.name}</option>}
        {catalog.exercises.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
      </select></Field>}
      <div className="sl-fields">
        {metrics && <Field label={unit ? `Исходное значение, ${unit}` : "Исходное значение"} type="number" min="0"
          step="0.01" required value={form.startValue} onChange={change("startValue")} />}
        <Field label={unit ? `Целевое значение, ${unit}` : "Целевое значение"} type="number" min={step}
          max={form.goalType === "weekly" ? 70 : undefined} step={step} required value={form.targetValue} onChange={change("targetValue")} />
        <Field label="Дата начала" type="date" required value={form.startDate} onChange={change("startDate")} />
        <Field label="Дата окончания" type="date" min={form.startDate} value={form.targetDate} onChange={change("targetDate")} />
      </div>
      <ErrorMessage message={action.error} />
      <div className="sl-actions"><Button variant="quiet" onClick={close}>Закрыть</Button>
        <Button type="submit" disabled={action.busy}>Сохранить цель</Button></div>
    </form>
  </Card>;
}

export function GoalsPage() {
  const showConfirmation = useConfirm();
  const [params] = useSearchParams();
  const goals = useQuery(`/goals?${zoneQuery}`);
  const [editing, setEditing] = useState(params.has("new") ? "new" : null);
  const catalog = useQuery(editing ? "/catalog" : null);
  const action = useAction();
  return <div className="sl-stack">
    <PageHeader title="Цели" />
    <div><Button onClick={() => setEditing("new")}>Поставить цель</Button></div>
    <QueryState query={goals} /><QueryState query={catalog} />
    {editing && catalog.data && <GoalForm key={editing === "new" ? editing : editing.id}
      item={editing === "new" ? undefined : editing} catalog={catalog.data} close={() => setEditing(null)} reload={goals.reload} />}
    <ErrorMessage message={action.error} />
    {goals.data && (goals.data.length ? <div className="sl-grid">{goals.data.map((goal) => (
      <GoalCard key={goal.id} goal={goal}><div className="sl-row">
        <Button variant="secondary" onClick={() => setEditing(goal)}>Редактировать</Button>
        <Button variant="danger" disabled={action.busy} onClick={() => {
          showConfirmation({
            title: "Убрать цель?",
            message: goal.title,
            label: "Убрать цель",
            onConfirm: () => action.run(async () => {
              await trainingRequest(`/goals/${goal.id}`, { method: "DELETE" });
              if (editing?.id === goal.id) setEditing(null);
              goals.reload();
            })
          });
        }}>Убрать цель</Button>
      </div></GoalCard>
    ))}</div> : <Empty title="Целей пока нет"><p>Можно выбрать частоту тренировок, замер тела или результат упражнения.</p></Empty>)}
  </div>;
}
