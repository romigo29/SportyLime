import { useState } from "react";
import { trainingRequest, useAction, useQuery } from "./api.js";
import { changeDay, dateTimeInput, formatDate, formatDuration, formatMoment, formatNumber, localDate, periodQuery } from "./values.js";
import { GoalCard } from "./GoalsPage.jsx";
import { DeleteHistoryWorkout } from "./DeleteHistoryWorkout.jsx";
import { MeasurementFields } from "./MeasurementFields.jsx";
import { MeasurementHistory } from "./MeasurementHistory.jsx";
import { PersonalRecords } from "./PersonalRecords.jsx";
import { SessionMuscleLoad } from "./SessionMuscleLoad.jsx";
import { BarChart, Button, Card, Empty, ErrorMessage, Field, Options, PageHeader, QueryState } from "./ui.jsx";

const metrics = {
  count: { label: "Количество тренировок", unit: "трен." },
  durationMinutes: { label: "Длительность", unit: "мин" },
  volume: { label: "Силовой объём", unit: "кг" }
};
const dateLabel = (date) => formatDate(date, { day: "numeric", month: "numeric" });
const measurementChartLimit = 20;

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

function MeasurementForm({ types, latest, close, onSaved }) {
  const [initialDate] = useState(dateTimeInput);
  const [recordedAt, setDate] = useState(initialDate);
  const [values, setValues] = useState({});
  const action = useAction();
  const filled = Object.entries(values).filter(([, value]) => value !== "")
    .map(([metricTypeId, value]) => ({ metricTypeId, value: Number(value) }));
  function submit(event) {
    event.preventDefault();
    if (!filled.length) return;
    action.run(async () => {
      const saved = await trainingRequest("/progress", {
        method: "POST",
        body: { recordedAt: recordedAt === initialDate ? undefined : new Date(recordedAt).toISOString(), values: filled }
      });
      onSaved(saved, filled[0].metricTypeId);
    });
  }
  return <Card className="sl-tint">
    <form className="sl-form" onSubmit={submit}>
      <h3>Новый замер</h3>
      <Field label="Дата и время замера" type="datetime-local" required value={recordedAt} max={dateTimeInput()} disabled={action.busy}
        onChange={(event) => setDate(event.target.value)} />
      <MeasurementFields types={types} latest={latest} values={values} disabled={action.busy}
        onChange={(changes) => setValues((current) => ({ ...current, ...changes }))} />
      <ErrorMessage message={action.error} />
      <div className="sl-actions"><Button variant="quiet" onClick={close} disabled={action.busy}>Отмена</Button>
        <Button type="submit" disabled={action.busy || !filled.length}>Сохранить значения</Button></div>
    </form>
  </Card>;
}

function NewMeasurement({ types, close, onSaved }) {
  const latest = useQuery("/profile");
  return <>
    <QueryState query={latest} />
    {latest.data ? <MeasurementForm types={types} latest={latest.data} close={close} onSaved={onSaved} /> :
      <div><Button variant="quiet" onClick={close}>Отмена</Button></div>}
  </>;
}

function Measurements({ query, types, selected, onSelect, period, onChanged }) {
  const metric = types.find(({ id }) => id === selected) ?? types[0];
  if (!metric) return null;
  const records = query.data ?? [];
  const series = records.flatMap((item) => item.values.filter(({ metricTypeId }) => metricTypeId === metric.id)
    .map(({ value }) => ({ date: item.recordedAt, value: Number(value) })));
  const ascending = series.slice().reverse();
  const chart = ascending.length <= measurementChartLimit ? ascending :
    Array.from({ length: measurementChartLimit }, (_, index) =>
      ascending[Math.round(index * (ascending.length - 1) / (measurementChartLimit - 1))]);
  const delta = series.length > 1 ? series[0].value - series.at(-1).value : null;
  return <Card className="sl-stack">
    <div className="sl-row sl-between"><h3>Динамика замеров</h3>
      <Field label="Показатель тела"><select value={metric.id} onChange={(event) => onSelect(event.target.value)}>
        {types.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></Field>
    </div>
    {period.valid && <p className="sl-muted">{formatDate(period.from)} — {formatDate(period.to)}</p>}
    <QueryState query={query} />
    {query.data && (chart.length ? <>
      <p>{metric.name} · {formatNumber(series[0].value)} {metric.unit}
        {delta !== null && ` · изменение ${delta > 0 ? "+" : ""}${formatNumber(delta)} ${metric.unit}`}</p>
      <BarChart unit={metric.unit} points={chart.map((item) => ({
        label: dateLabel(item.date), detail: formatMoment(item.date), value: item.value
      }))} />
    </> : <p className="sl-muted">Замеров по этому показателю за период нет.</p>)}
    {records.length > 0 && <MeasurementHistory records={records} selectedMetricId={metric.id} onChanged={onChanged} />}
  </Card>;
}

export function ProgressPage() {
  const period = usePeriod();
  const dateQuery = period.valid ? periodQuery(period.from, period.to) : null;
  const query = useQuery(dateQuery ? `/progress?${dateQuery}` : null);
  const measurementQuery = useQuery(dateQuery ? `/progress/measurements?${dateQuery}` : null);
  const catalog = useQuery("/catalog");
  const [field, setField] = useState("count");
  const [measuring, setMeasuring] = useState(false);
  const [savedMeasurement, setSavedMeasurement] = useState(null);
  const [selectedMetric, setSelectedMetric] = useState("");
  const data = query.data;

  function measurementSaved(record, metricTypeId) {
    setSelectedMetric(metricTypeId);
    setSavedMeasurement(record);
    setMeasuring(false);
    measurementQuery.reload();
    query.reload();
  }

  return <div className="sl-stack">
    <PageHeader title="Прогресс" />
    <PeriodFields period={period}>
      <Field label="Показатель графика"><Options options={Object.fromEntries(Object.entries(metrics).map(([key, item]) => [key, item.label]))}
        value={field} onChange={(event) => setField(event.target.value)} /></Field>
    </PeriodFields>
    <QueryState query={query} />
    {data && <Card className="sl-stack">
      <h2>{metrics[field].label} за период</h2>
      <BarChart showUnit wholeNumbers={field === "count"} unit={metrics[field].unit} points={trainingPoints(data.days, period.from, period.to, field)} />
    </Card>}
    <section className="sl-stack" aria-labelledby="progress-measurements">
      <h2 className="sl-section-title" id="progress-measurements">Замеры</h2>
      <div className="sl-row">
        <Button disabled={measuring || !catalog.data} onClick={() => {
          setSavedMeasurement(null);
          setMeasuring(true);
        }}>Создать замер</Button>
        {savedMeasurement && <span role="status">Замер сохранён · {formatMoment(savedMeasurement.recordedAt)}</span>}
      </div>
      <QueryState query={catalog} />
      {measuring && catalog.data && <NewMeasurement types={catalog.data.metricTypes}
        close={() => setMeasuring(false)} onSaved={measurementSaved} />}
      {catalog.data && <Measurements query={measurementQuery} types={catalog.data.metricTypes}
        selected={selectedMetric} onSelect={setSelectedMetric} period={period} onChanged={(record) => {
          setSavedMeasurement(record ?? null);
          measurementQuery.reload();
          query.reload();
        }} />}
    </section>
    {data && <>
      <PersonalRecords records={data.personalRecords} from={period.from} to={period.to} />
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
    <PageHeader title="История" />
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
