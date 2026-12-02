import { useState } from "react";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { changeDay, dateTimeInput, formatDate, formatDuration, formatMoment, formatNumber, localDate, periodQuery } from "./values.js";
import { GoalCard } from "./GoalsPage.jsx";
import { DeleteHistoryWorkout } from "./DeleteHistoryWorkout.jsx";
import { SessionMuscleLoad } from "./SessionMuscleLoad.jsx";
import { BarChart, Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState } from "./ui.jsx";

const metrics = {
  count: { label: "Количество тренировок", unit: "трен." },
  durationMinutes: { label: "Длительность", unit: "мин" },
  volume: { label: "Силовой объём", unit: "кг" }
};
const dateLabel = (date) => formatDate(date, { day: "numeric", month: "numeric" });

function usePeriod() {
  const [from, setFrom] = useState(changeDay(localDate(), -29));
  const [to, setTo] = useState(localDate);
  return { from, to, setFrom, setTo, valid: Boolean(from && to && from <= to) };
}

function PeriodFields({ period, children }) {
  return <Card className="sl-stack sl-compact">
    <div className="sl-fields">
      <Field label="Начало периода" type="date" value={period.from} max={period.to} onChange={(event) => period.setFrom(event.target.value)} />
      <Field label="Конец периода" type="date" value={period.to} min={period.from} onChange={(event) => period.setTo(event.target.value)} />
      {children}
    </div>
    {!period.valid && <ErrorMessage message="Выберите корректный период." />}
  </Card>;
}

function trainingPoints(days, from, to, field) {
  const dayMs = 86400000;
  const count = Math.round((Date.parse(to) - Date.parse(from)) / dayMs) + 1;
  const bucketSize = Math.max(1, Math.ceil(count / 16));
  const points = Array.from({ length: Math.ceil(count / bucketSize) }, (_, index) => {
    const first = index * bucketSize;
    const last = Math.min(first + bucketSize - 1, count - 1);
    const start = dateLabel(changeDay(from, first));
    return { label: first === last ? start : `${start}–${dateLabel(changeDay(from, last))}`, value: 0 };
  });
  for (const day of days) {
    const index = Math.floor((Date.parse(day.date) - Date.parse(from)) / dayMs / bucketSize);
    if (points[index]) points[index].value += day[field];
  }
  return points;
}

function MeasurementForm({ types, close, reload }) {
  const [initialDate] = useState(dateTimeInput);
  const [recordedAt, setDate] = useState(initialDate);
  const [values, setValues] = useState({});
  const action = useAction();
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      const filled = Object.entries(values).filter(([, value]) => value !== "").map(([metricTypeId, value]) => ({ metricTypeId, value: Number(value) }));
      await trainingRequest("/progress", {
        method: "POST",
        body: { recordedAt: recordedAt === initialDate ? undefined : new Date(recordedAt).toISOString(), values: filled }
      });
      reload();
      close();
    });
  }
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={submit}>
      <h2>Новый замер</h2>
      <Field label="Дата и время замера" type="datetime-local" required value={recordedAt} onChange={(event) => setDate(event.target.value)} />
      <div className="sl-fields">{types.map(({ id, name, unit }) => <Field key={id} label={`${name}, ${unit}`} type="number"
        min="0.01" max={unit === "%" ? 100 : 1000} step="0.01" value={values[id] ?? ""}
        onChange={(event) => setValues((current) => ({ ...current, [id]: event.target.value }))} />)}</div>
      <ErrorMessage message={action.error} />
      <div className="sl-actions"><Button variant="quiet" onClick={close}>Закрыть</Button>
        <Button type="submit" disabled={action.busy}>Сохранить замер</Button></div>
    </form>
  </Card>;
}

function Measurements({ records, types }) {
  const [selected, setSelected] = useState("");
  const metric = types.find(({ id }) => id === selected) ?? types[0];
  if (!metric) return null;
  const series = records.flatMap((item) => item.values.filter(({ metricTypeId }) => metricTypeId === metric.id)
    .map(({ value }) => ({ date: item.recordedAt, value: Number(value) })));
  const chart = series.slice(0, 20).reverse();
  const delta = series.length > 1 ? series[0].value - series.at(-1).value : null;
  return <Card className="sl-stack">
    <div className="sl-row sl-between"><h2>Динамика замеров</h2>
      <Field label="Показатель тела"><select value={metric.id} onChange={(event) => setSelected(event.target.value)}>
        {types.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></Field>
    </div>
    {chart.length ? <>
      <p>{metric.name} · {formatNumber(series[0].value)} {metric.unit}
        {delta !== null && ` · изменение ${delta > 0 ? "+" : ""}${formatNumber(delta)} ${metric.unit}`}</p>
      <BarChart unit={metric.unit} points={chart.map((item) => ({ label: dateLabel(item.date), value: item.value }))} />
      <details><summary>Все замеры за период</summary>
        <ul className="sl-list">{records.map((item) => <li key={item.id}><strong>{formatMoment(item.recordedAt)}</strong>
          {item.values.map(({ metricType, value }) => <span key={metricType.id}> · {metricType.name} {formatNumber(value)} {metricType.unit}</span>)}</li>)}</ul>
      </details>
    </> : <p className="sl-muted">Замеров по этому показателю за период нет.</p>}
  </Card>;
}

export function ProgressPage() {
  const period = usePeriod();
  const query = useQuery(period.valid ? `/progress?${periodQuery(period.from, period.to)}` : null);
  const catalog = useQuery("/catalog");
  const [field, setField] = useState("count");
  const [measuring, setMeasuring] = useState(false);
  const data = query.data;
  return <div className="sl-stack">
    <PageHeader title="Прогресс" />
    <div><Button onClick={() => setMeasuring(true)}>Добавить замер</Button></div>
    <QueryState query={catalog} />
    {measuring && catalog.data && <MeasurementForm types={catalog.data.metricTypes} close={() => setMeasuring(false)} reload={query.reload} />}
    <PeriodFields period={period}>
      <Field label="Показатель графика"><Options options={Object.fromEntries(Object.entries(metrics).map(([key, item]) => [key, item.label]))}
        value={field} onChange={(event) => setField(event.target.value)} /></Field>
    </PeriodFields>
    <QueryState query={query} />
    {data && <>
      <div className="sl-grid">{Object.entries(metrics).map(([key, { label, unit }]) => (
        <Card key={key} className="sl-tint sl-stack sl-compact"><h2>{label}</h2><strong className="sl-metric">{formatNumber(data.summary[key])} {unit}</strong></Card>
      ))}</div>
      <Card className="sl-stack">
        <h2>{metrics[field].label} за период</h2>
        <BarChart wholeNumbers={field === "count"} unit={metrics[field].unit} points={trainingPoints(data.days, period.from, period.to, field)} />
      </Card>
      {catalog.data && <Measurements records={data.measurements} types={catalog.data.metricTypes} />}
      <Card className="sl-stack sl-compact">
        <h2>Личные рекорды за период</h2>
        {data.personalRecords.length ? <ul className="sl-list">{data.personalRecords.map((item) => (
          <li key={item.id} className="sl-row sl-between"><strong>{item.name}</strong><span>{formatNumber(item.value)} {item.unit} · {formatDate(item.date)}</span></li>
        ))}</ul> : <p className="sl-muted">За выбранный период новых рекордов нет.</p>}
      </Card>
      {data.goals.length > 0 && <><h2 className="sl-section-title">Текущие цели</h2>
        <div className="sl-grid">{data.goals.map((goal) => <GoalCard key={goal.id} goal={goal} />)}</div></>}
    </>}
  </div>;
}

export function HistoryPage() {
  const period = usePeriod();
  const query = useQuery(period.valid ? `/history?${periodQuery(period.from, period.to)}` : null);
  const [deleted, setDeleted] = useState([]);
  const days = new Map();
  for (const item of query.data ?? []) {
    if (deleted.includes(item.id)) continue;
    const date = localDate(item.endedAt);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(item);
  }
  return <div className="sl-stack">
    <PageHeader title="История"><Button variant="secondary" to="/dashboard/history/load">Нагрузка за неделю</Button></PageHeader>
    <PeriodFields period={period} />
    <QueryState query={query} />
    {query.data && (days.size ? [...days].map(([date, items]) => <section key={date} className="sl-stack sl-compact">
      <h2 className="sl-history-date"><time dateTime={date}>{formatDate(date, {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
      })}</time></h2>
      {items.map((item) => <Card key={item.id} className="sl-history-card">
        <div className="sl-stack sl-compact">
          <div className="sl-row"><h3>{item.title}</h3>
            <time className="sl-history-time" dateTime={item.endedAt}>{formatDate(item.endedAt, { timeStyle: "short" })}</time>
          </div>
          <p className="sl-muted">{item.exercises} упр. · {item.sets} подх. · {formatDuration(item.durationSeconds)}
            {item.volume > 0 && ` · объём ${formatNumber(item.volume)} кг`}</p>
        </div>
        {item.muscleLoad?.length > 0 && <SessionMuscleLoad groups={item.muscleLoad.slice(0, 3)} />}
        <div className="sl-stack sl-compact sl-history-actions">
          <Button variant="secondary" to={`/dashboard/history/${item.id}`}>Посмотреть результат</Button>
          <DeleteHistoryWorkout id={item.id} title={item.title} onDelete={(id) => {
            setDeleted((current) => [...current, id]);
            query.reload();
          }} />
        </div>
      </Card>)}
    </section>) : <Empty title="За этот период нет завершённых тренировок"><Button variant="secondary" to="/dashboard/calendar">Открыть календарь</Button></Empty>)}
  </div>;
}
