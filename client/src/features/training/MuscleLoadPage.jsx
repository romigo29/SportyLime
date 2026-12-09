import { useState } from "react";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { MuscleFigures } from "./MusclePicker.jsx";
import { changeDay, formatDate, formatMoment, localDate, periodQuery } from "./values.js";
import { Button, Card, ErrorMessage, PageHeader, QueryState } from "./ui.jsx";

function currentMonday() {
  const now = new Date();
  return changeDay(localDate(now), -((now.getDay() + 6) % 7));
}

export function MuscleLoadMap({ groups, selectedId, onSelect }) {
  const byName = new Map(groups.map((group) => [group.name, group]));
  const select = (id) => onSelect(id === selectedId ? null : id);
  const maxActual = Math.max(1, ...groups.map(({ actual }) => actual));
  const scale = Math.max(1, ...groups.map(({ planned, actual }) => Math.max(planned, actual)));
  if (!groups.length) return <p className="sl-muted">Нет подходов с указанными группами мышц за этот период.</p>;
  return <div className="sl-stack sl-compact">
    <div className="sl-load-map">
      <MuscleFigures compact regionProps={(name) => {
        const group = byName.get(name);
        return {
          "data-load": Math.ceil((group?.actual ?? 0) / maxActual * 3),
          ...(onSelect && group && { "data-selected": group.id === selectedId, onClick: () => select(group.id) })
        };
      }} />
      <ul className="sl-load-comparison" aria-label="План и факт по группам мышц">
        {groups.map(({ id, name, actual, planned }) => <li key={id}>
          <div>
            {onSelect ? <button className="sl-load-select" type="button" aria-pressed={id === selectedId}
              onClick={() => select(id)}>{name}</button> : <strong>{name}</strong>}
            <span>{actual} факт / {planned} план</span>
          </div>
          <span className="sl-load-track" aria-hidden="true">
            <i style={{ width: `${planned / scale * 100}%` }} />
            <i style={{ width: `${actual / scale * 100}%` }} />
          </span>
        </li>)}
      </ul>
    </div>
    {onSelect && <p className="sl-muted">Выберите группу на силуэте или в списке, чтобы посмотреть упражнения.</p>}
    <p className="sl-muted">Цвет показывает число выполненных подходов относительно других групп. Один подход может учитываться в нескольких группах.</p>
  </div>;
}

function WeekLoad({ monday, recommendationsOnly = false }) {
  const sunday = changeDay(monday, 6);
  const period = periodQuery(monday, sunday);
  const query = useQuery(`/muscle-load/week?${period}`);
  const action = useAction();
  const [message, setMessage] = useState("");
  function decide(item, decision) {
    setMessage("");
    action.run(async () => {
      try {
        await trainingRequest("/muscle-load/decision", { method: "POST", body: {
          ...Object.fromEntries(new URLSearchParams(period)), groupId: item.groupId, scheduleId: item.scheduleId,
          rowId: item.rowId, beforeSets: item.beforeSets, direction: item.direction, decision
        } });
        setMessage(decision === "accepted" ? "Число подходов в календаре изменено." : "Рекомендация отклонена.");
        query.reload();
      } catch (error) {
        if (error.status === 409) query.reload();
        throw error;
      }
    });
  }
  return <div className="sl-stack sl-compact">
    <QueryState query={query} />
    {query.data && <>
      {!recommendationsOnly && <Card className="sl-stack sl-compact">
        <h2>План и факт за неделю</h2>
        <MuscleLoadMap groups={query.data.groups} />
      </Card>}
      {!recommendationsOnly && <h2 className="sl-section-title">Рекомендации</h2>}
      <p className="sl-muted">FitFlow сравнивает выполненные подходы с планом на прошедшие занятия и предлагает правку предстоящего занятия этой недели.</p>
      {message && <p role="status">{message}</p>}
      <ErrorMessage message={action.error} />
      {query.data.recommendations.length ? query.data.recommendations.map((item) => <Card className="sl-stack sl-compact" key={item.groupId}>
        <h3>{item.direction === "increase" ? "Увеличить нагрузку" : "Снизить нагрузку"} — {item.name.toLocaleLowerCase("ru")}</h3>
        <p>Выполнено {item.actual} из {item.elapsedPlan} подходов по прошедшей части плана.</p>
        <p><strong>{item.exerciseName}:</strong> {item.beforeSets} → {item.afterSets} подх.</p>
        <p className="sl-muted">{item.workoutName} · {formatMoment(item.scheduledAt)}
          {item.otherMuscles.length > 0 && ` · также затронет: ${item.otherMuscles.join(", ")}`}</p>
        <div className="sl-row">
          <Button disabled={action.busy || query.loading} onClick={() => decide(item, "accepted")}>Принять</Button>
          <Button variant="secondary" disabled={action.busy || query.loading} onClick={() => decide(item, "rejected")}>Отклонить</Button>
        </div>
      </Card>) : <p className="sl-muted">Для этой недели пока нет предложений.</p>}
    </>}
  </div>;
}

export function SessionWeekRecommendations() {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Рекомендации на неделю</summary>
    {open && <WeekLoad monday={currentMonday()} recommendationsOnly />}
  </details>;
}

export function MuscleLoadPage() {
  const [monday, setMonday] = useState(currentMonday);
  return <div className="sl-stack">
    <PageHeader title="Нагрузка по мышцам" />
    <Card className="sl-row sl-between">
      <Button variant="secondary" onClick={() => setMonday(changeDay(monday, -7))}>Предыдущая неделя</Button>
      <strong>{formatDate(monday)} – {formatDate(changeDay(monday, 6))}</strong>
      <Button variant="secondary" onClick={() => setMonday(changeDay(monday, 7))}>Следующая неделя</Button>
    </Card>
    <WeekLoad monday={monday} key={monday} />
  </div>;
}
