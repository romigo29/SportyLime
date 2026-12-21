import { circumferenceGroups } from "./MeasurementFields.jsx";
import { formatDate, formatNumber } from "./values.js";
import styles from "./MeasurementHistory.module.css";

const groups = [
  { label: "Вес", names: ["Масса тела"] },
  { label: "Процент жира", names: ["Процент жира"] },
  ...circumferenceGroups.map(({ label, fields }) => ({ label, names: fields.map(([, name]) => name) }))
];
const knownNames = new Set(groups.flatMap(({ names }) => names));
const normalizeName = (name) => name.replaceAll("ё", "е");

function historyMetrics(values) {
  const valuesByName = new Map(values.map((item) => [normalizeName(item.metricType.name), item]));
  const grouped = groups.map(({ label, names }) => ({
    label,
    readings: names.flatMap((name, index) => {
      const reading = valuesByName.get(name);
      return reading ? [{ ...reading, side: names.length === 2 ? ["Слева", "Справа"][index] : null }] : [];
    })
  })).filter(({ readings }) => readings.length > 0);
  const other = values.filter(({ metricType }) => !knownNames.has(normalizeName(metricType.name)))
    .map((item) => ({ label: item.metricType.name, readings: [item] }));
  return [...grouped, ...other];
}

export function MeasurementHistory({ records, selectedMetricId }) {
  return <details className={styles.history}>
    <summary className={styles.summary}>
      <span>Все замеры за период</span>
      <span className={styles.count}>{formatNumber(records.length)}</span>
    </summary>
    <ol className={styles.timeline}>
      {records.map(({ id, recordedAt, values }) => <li key={id} className={styles.record}>
        <header className={styles.header}>
          <time dateTime={recordedAt}>{formatDate(recordedAt, { day: "numeric", month: "long", year: "numeric" })}
            <span>{formatDate(recordedAt, { hour: "2-digit", minute: "2-digit" })}</span>
          </time>
        </header>
        <dl className={styles.metrics}>
          {historyMetrics(values).map(({ label, readings }) => {
            const active = readings.some(({ metricTypeId }) => metricTypeId === selectedMetricId);
            return <div key={readings[0].metricTypeId} className={styles.metric} data-selected={active}>
              <dt>{label}</dt>
              <dd className={styles.readings}>{readings.map(({ metricType, metricTypeId, side, value }) =>
                <span key={metricTypeId} className={styles.reading} data-selected={metricTypeId === selectedMetricId}>
                  {side && <span className={styles.side}>{side}</span>}
                  <strong>{formatNumber(Number(value))} <small>{metricType.unit}</small></strong>
                </span>)}</dd>
            </div>;
          })}
        </dl>
      </li>)}
    </ol>
  </details>;
}
