import { useState } from "react";
import { useConfirm } from "../../components/Modal.jsx";
import { trainingRequest, useAction } from "./api.js";
import { circumferenceGroups } from "./MeasurementFields.jsx";
import { dateTimeInput, formatDate, formatMoment, formatNumber } from "./values.js";
import { Button, ErrorMessage, Field } from "./ui.jsx";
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

function EditMeasurement({ record, close, onChanged }) {
  const initialDate = dateTimeInput(record.recordedAt);
  const [recordedAt, setDate] = useState(initialDate);
  const [values, setValues] = useState(() => Object.fromEntries(record.values.map(({ metricTypeId, value }) => [metricTypeId, value])));
  const action = useAction();
  return <form className={`sl-form ${styles.edit}`} onSubmit={(event) => {
    event.preventDefault();
    action.run(async () => {
      const saved = await trainingRequest(`/progress/measurements/${record.id}`, { method: "PUT", body: {
        recordedAt: recordedAt === initialDate ? record.recordedAt : new Date(recordedAt).toISOString(),
        values: record.values.map(({ metricTypeId }) => ({ metricTypeId, value: Number(values[metricTypeId]) }))
      } });
      close();
      onChanged(saved);
    });
  }}>
    <Field label="Дата и время замера" type="datetime-local" required value={recordedAt} max={dateTimeInput()}
      disabled={action.busy} onChange={(event) => setDate(event.target.value)} />
    <div className="sl-fields">{record.values.map(({ metricTypeId, metricType: { name, unit } }) => (
      <Field key={metricTypeId} label={`${name}, ${unit}`} type="number" required step="0.01"
        min={name === "Масса тела" ? 20 : 0.01} max={name === "Масса тела" ? 700 : unit === "%" ? 100 : 1000}
        disabled={action.busy} value={values[metricTypeId]}
        onChange={(event) => setValues((current) => ({ ...current, [metricTypeId]: event.target.value }))} />
    ))}</div>
    <ErrorMessage message={action.error} />
    <div className="sl-row"><Button type="submit" disabled={action.busy}>Сохранить изменения</Button>
      <Button variant="quiet" disabled={action.busy} onClick={close}>Отмена</Button></div>
  </form>;
}

export function MeasurementHistory({ records, selectedMetricId, onChanged }) {
  const [editing, setEditing] = useState(null);
  const action = useAction();
  const confirm = useConfirm();
  return <details className={styles.history}>
    <summary className={styles.summary}>
      <span>Все замеры за период</span>
      <span className={styles.count}>{formatNumber(records.length)}</span>
    </summary>
    <ol className={styles.timeline}>
      {records.map((record) => { const { id, recordedAt, values } = record; return <li key={id} className={styles.record}>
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
        {editing === id ? <EditMeasurement record={record} close={() => setEditing(null)} onChanged={onChanged} /> :
          <div className={`sl-row ${styles.edit}`}>
            <Button variant="secondary" disabled={action.busy} onClick={() => setEditing(id)}>Редактировать</Button>
            <Button variant="danger" disabled={action.busy} onClick={() => confirm({
              title: "Удалить замер?", message: `Замер от ${formatMoment(recordedAt)} будет удалён из истории.`, label: "Удалить",
              onConfirm: () => action.run(async () => {
                await trainingRequest(`/progress/measurements/${id}`, { method: "DELETE" });
                onChanged();
              })
            })}>Удалить</Button>
          </div>}
      </li>; })}
    </ol>
    <ErrorMessage message={action.error} />
  </details>;
}
