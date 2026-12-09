import { useState } from "react";
import { ageGroups, sexGroups } from "../auth/demographics.js";
import { useQuery } from "./api.js";
import { Card, Field, Options, QueryState } from "./ui.jsx";
import { formatNumber } from "./values.js";
import styles from "./AdminDemographics.module.css";

const metrics = { users: "Клиенты", completed: "Завершённые занятия" };

function Distribution({ title, labels, groups, metric }) {
  const rows = Object.entries(labels).map(([key, label]) => ({ key, label, value: groups[key]?.[metric] ?? 0 }));
  const total = rows.reduce((sum, { value }) => sum + value, 0);

  return <section className={styles.distribution}>
    <h3>{title}</h3>
    <ul className={styles.rows} aria-label={title}>
      {rows.map(({ key, label, value }) => <li key={key} className={styles.row}>
        <span>{label}</span>
        <strong>{formatNumber(value)}</strong>
        <div className={styles.track} aria-hidden="true">
          <div className={key === "unknown" ? styles.unknown : styles.fill}
            style={{ width: total ? `${value / total * 100}%` : "0%" }} />
        </div>
      </li>)}
    </ul>
  </section>;
}

export function AdminDemographics() {
  const query = useQuery("/admin/statistics/demographics");
  const [metric, setMetric] = useState("users");
  return <Card className="sl-stack">
    <div className="sl-row sl-between">
      <div>
        <h2>Клиенты по полу и возрасту</h2>
        <p className="sl-muted">За всё время · возраст по дате рождения</p>
      </div>
      <Field label="Показатель">
        <Options options={metrics} value={metric} onChange={(event) => setMetric(event.target.value)} />
      </Field>
    </div>
    <QueryState query={query} />
    {query.data && <div className={styles.distributions} aria-live="polite">
      <Distribution title="По полу" labels={sexGroups} groups={query.data.bySex} metric={metric} />
      <Distribution title="По возрасту" labels={ageGroups} groups={query.data.byAge} metric={metric} />
    </div>}
  </Card>;
}
