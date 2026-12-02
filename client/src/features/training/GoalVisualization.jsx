import { formatDate, formatNumber } from "./values.js";

const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const shortDate = (date) => formatDate(date, { day: "numeric", month: "short" });
const displayValue = (value, unit) => `${formatNumber(value)} ${unit}`.trim();

function GoalWeek({ week }) {
  return <section className="sl-stack sl-compact" aria-label="Отметки тренировок за неделю">
    <p className="sl-muted">{shortDate(week[0].date)} – {shortDate(week.at(-1).date)}</p>
    <ol className="sl-goal-week">
      {week.map(({ date, count, inPeriod, future }, index) => {
        const status = !inPeriod ? "Вне периода цели" : future ? "Предстоящий день" : count ? `Завершено занятий: ${count}` : "Без тренировок";
        const state = !inPeriod || future ? "inactive" : count ? "done" : "empty";
        return <li key={date} data-state={state} title={`${shortDate(date)} · ${status}`}>
          <span>{weekdays[index]}</span>
          <strong aria-hidden="true">{state === "done" ? count === 1 ? "✓" : count : "–"}</strong>
          <span className="sl-visually-hidden">{shortDate(date)}. {status}</span>
        </li>;
      })}
    </ol>
  </section>;
}

function GoalTrend({ goal }) {
  const { points, totalPoints } = goal.visual;
  const isMeasurement = goal.goalType === "metric";
  const label = isMeasurement ? "Динамика замеров" : "Динамика результата";
  const target = Number(goal.targetValue);
  if (!points.length) return <p className="sl-muted">
    {isMeasurement ? "За период цели пока нет замеров." : "За период цели пока нет записанного результата по упражнению."}
  </p>;

  const values = points.map(({ value }) => value);
  const low = Math.min(target, ...values);
  const high = Math.max(target, ...values);
  const padding = (high - low || Math.max(1, high * 0.1)) * 0.14;
  const min = Math.max(0, low - padding);
  const max = high + padding;
  const y = (value) => 110 - (value - min) / (max - min) * 100;
  const start = Date.parse(points[0].at);
  const span = Date.parse(points.at(-1).at) - start;
  const x = (at, index) => span ? 10 + (Date.parse(at) - start) / span * 290 :
    points.length === 1 ? 155 : 10 + index / (points.length - 1) * 290;
  const targetY = y(target);
  return <section className="sl-stack sl-compact">
    <h4 className="sl-goal-trend-title">{label}</h4>
    <div className="sl-goal-trend-values">
      <span>Последний результат <strong>{displayValue(values.at(-1), goal.unit)}</strong></span>
      <span className="sl-goal-target">Цель <strong>{displayValue(target, goal.unit)}</strong></span>
    </div>
    <svg className="sl-goal-trend" viewBox="0 0 310 120" role="img"
      aria-label={`${label}. Последний результат ${displayValue(values.at(-1), goal.unit)}. Цель ${displayValue(target, goal.unit)}.`}>
      {[10, 60, 110].map((line) => <line key={line} className="sl-goal-grid-line" x1="10" x2="300" y1={line} y2={line} />)}
      <line className="sl-goal-target-line" x1="10" x2="300" y1={targetY} y2={targetY} />
      {points.length > 1 && <polyline className="sl-goal-series"
        points={points.map(({ at, value }, index) => `${x(at, index)},${y(value)}`).join(" ")} />}
      {points.map(({ at, date, value }, index) => <circle key={index} cx={x(at, index)} cy={y(value)} r="3.3">
        <title>{shortDate(date)} · {displayValue(value, goal.unit)}</title>
      </circle>)}
    </svg>
    <div className="sl-goal-trend-dates">
      <span>{shortDate(points[0].date)}</span>
      {points[0].date !== points.at(-1).date && <span>{shortDate(points.at(-1).date)}</span>}
    </div>
    <details>
      <summary>{totalPoints > points.length ? `Последние ${points.length} из ${totalPoints} записей` :
        isMeasurement ? "Точные значения замеров" : "Лучшие подходы по занятиям"}</summary>
      <ul className="sl-list">{[...points].reverse().map(({ date, value }, index) => <li key={index} className="sl-row sl-between">
        <span>{formatDate(date)}</span><strong>{displayValue(value, goal.unit)}</strong>
      </li>)}</ul>
    </details>
  </section>;
}

export function GoalVisualization({ goal }) {
  if (!goal.visual) return null;
  return goal.visual.week ? <GoalWeek week={goal.visual.week} /> : <GoalTrend goal={goal} />;
}
