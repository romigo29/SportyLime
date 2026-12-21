import { useId } from "react";
import { Card } from "./ui.jsx";
import { formatDate, formatDuration, formatNumber } from "./values.js";
import styles from "./PersonalRecords.module.css";

const periodFormat = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const exercisePlural = new Intl.PluralRules("ru");
const exerciseForms = { one: "упражнение", few: "упражнения", many: "упражнений" };
const dayAndMonth = { day: "numeric", month: "long" };

export function PersonalRecords({ records, from, to }) {
  const headingId = useId();
  const count = records.length;
  const range = periodFormat.formatRange(new Date(`${from}T12:00`), new Date(`${to}T12:00`));
  const dateOptions = from.slice(0, 4) === to.slice(0, 4) ? dayAndMonth : { ...dayAndMonth, year: "numeric" };

  return <section className="sl-stack" aria-labelledby={headingId}>
    <h2 id={headingId} className={`sl-section-title ${styles.title}`}>
      <svg className="sl-inline-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 4v5m-4 1h8" />
      </svg>
      Личные рекорды
    </h2>
    <Card className="sl-stack">
      <p className={styles.period}>{range}{count > 0 && ` · ${formatNumber(count)} ${exerciseForms[exercisePlural.select(count)]}`}</p>
      {count > 0 ? <ul className={styles.grid} role="list">
        {records.map(({ id, name, value, unit, date }) => <li className={styles.record} key={id}>
          <h3>{name}</h3>
          <p><strong className={styles.result}>{unit === "с" ? formatDuration(value) :
            <>{formatNumber(value)} <span className={styles.unit}>{unit}</span></>}</strong></p>
          <time dateTime={date} className={styles.date}>{formatDate(date, dateOptions)}</time>
        </li>)}
      </ul> : <p className="sl-muted">За выбранный период новых рекордов нет.</p>}
    </Card>
  </section>;
}
