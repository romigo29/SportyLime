import { useState } from "react";
import { ageGroups, sexGroups } from "../auth/demographics.js";
import { useQuery } from "./api.js";
import { BarChart, Button, Card, Field, Options, QueryState } from "./ui.jsx";
import { changeDay, formatDate, formatNumber, zoneQuery } from "./values.js";
import styles from "./AdminActivity.module.css";

const periods = { 7: "7 дней", 28: "4 недели" };
const sexFilters = { all: "Любой", ...sexGroups };
const ageFilters = { all: "Все группы", ...ageGroups };
const tabs = { exercises: "Упражнения", equipment: "Тренажёры", programs: "Программы" };
const rankingDetails = {
  exercises: "Завершённые занятия с упражнением",
  equipment: "Завершённые занятия с упражнениями на тренажёре",
  programs: "Завершённые занятия по общим программам"
};
const shortDate = (date) => formatDate(date, { day: "2-digit", month: "2-digit" });

function Trend({ trend, period }) {
  const daily = period === "7";
  const points = trend.map(({ date, value }) => ({
    label: shortDate(date),
    detail: daily ? formatDate(date) : `${shortDate(date)}–${shortDate(changeDay(date, 6))}`,
    value
  }));
  const total = points.reduce((sum, { value }) => sum + value, 0);
  return <>
    <p className="sl-muted">
      {shortDate(trend[0].date)}–{shortDate(changeDay(trend.at(-1).date, daily ? 0 : 6))}
      {" · "}{daily ? "По дням" : "По неделям"}
    </p>
    <p className={styles.total}><strong>{formatNumber(total)}</strong> завершённых занятий</p>
    <BarChart points={points} unit="занятий" wholeNumbers showValues />
    {total === 0 && <p className="sl-muted">За выбранный период занятий нет.</p>}
  </>;
}

function Ranking({ category, entries }) {
  if (!entries.length) return <p className="sl-muted">Для выбранных фильтров данных нет.</p>;
  return <ol className={styles.ranking} aria-label={tabs[category]}>
    {entries.map(({ id, name, value }) => <li key={id}>
      <span>{name}</span><strong>{formatNumber(value)}</strong>
      <div className={styles.track} aria-hidden="true">
        <span style={{ width: `${value / entries[0].value * 100}%` }} />
      </div>
    </li>)}
  </ol>;
}

export function AdminActivity() {
  const [period, setPeriod] = useState("28");
  const [sex, setSex] = useState("all");
  const [age, setAge] = useState("all");
  const [category, setCategory] = useState("exercises");
  const params = new URLSearchParams(zoneQuery);
  params.set("period", period);
  params.set("sex", sex);
  params.set("age", age);
  const query = useQuery(`/admin/statistics/activity?${params}`);

  return <section className={styles.activity} aria-label="Активность клиентов">
    <Card className={styles.filters}>
      <Field label="Период"><Options options={periods} value={period} onChange={(event) => setPeriod(event.target.value)} /></Field>
      <Field label="Пол"><Options options={sexFilters} value={sex} onChange={(event) => setSex(event.target.value)} /></Field>
      <Field label="Возрастная группа"><Options options={ageFilters} value={age} onChange={(event) => setAge(event.target.value)} /></Field>
    </Card>
    <QueryState query={query} />
    <div className={styles.charts} aria-busy={query.loading}>
      <Card className={`sl-stack sl-compact ${styles.trend}`}>
        <h2>Динамика занятий</h2>
        {query.data && <Trend trend={query.data.trend} period={period} />}
      </Card>
      <Card className="sl-stack sl-compact">
        <h2>Топ‑5 за период</h2>
        <div className={styles.tabs} role="group" aria-label="Категория рейтинга">
          {Object.entries(tabs).map(([key, label]) => <Button key={key} variant={category === key ? "primary" : "quiet"}
            aria-pressed={category === key} onClick={() => setCategory(key)}>{label}</Button>)}
        </div>
        <p className="sl-muted">{rankingDetails[category]}</p>
        {query.data && <Ranking category={category} entries={query.data[category]} />}
      </Card>
    </div>
  </section>;
}
