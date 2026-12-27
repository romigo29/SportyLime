import { cloneElement, useId } from "react";
import { Link } from "react-router-dom";
import { ErrorMessage } from "../../components/Modal.jsx";
import { formatNumber } from "./values.js";
import "./training.css";

export function PageHeader({ title, description, children }) {
  return <header className="sl-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>;
}

export function Card({ children, className = "", ...props }) {
  return <section className={`sl-card ${className}`} {...props}>{children}</section>;
}

export function Button({ children, to, variant = "primary", ...props }) {
  const className = `sl-button sl-button--${variant}`;
  return to !== undefined ? <Link to={to} className={className} {...props}>{children}</Link> :
    <button type="button" className={className} {...props}>{children}</button>;
}

export function Field({ label, children, hideLabel = false, ...props }) {
  const fieldId = useId();
  return <div className="sl-field">
    <label htmlFor={fieldId} className={hideLabel ? "sl-visually-hidden" : undefined}>{label}</label>
    {children ? cloneElement(children, { id: fieldId }) : <input {...props} id={fieldId} />}
  </div>;
}

export function Options({ options, ...props }) {
  return <select {...props}>{Object.entries(options).map(([value, label]) => (
    <option key={value} value={value}>{label}</option>
  ))}</select>;
}

export { ErrorMessage };

export function QueryState({ query }) {
  if (query.loading) return <p className="sl-muted" role="status">Загрузка…</p>;
  if (!query.error) return null;
  return <div className="sl-stack"><ErrorMessage message={query.error} /><Button variant="secondary" onClick={query.reload}>Повторить</Button></div>;
}

export function Empty({ title, children }) {
  return <Card className="sl-empty"><h2>{title}</h2>{children}</Card>;
}

export function Status({ children, tone = "green" }) {
  return <span className={`sl-status sl-status--${tone}`}>{children}</span>;
}

export function ProgressBar({ value, label, orange = false }) {
  const percent = Math.max(0, Math.min(100, value));
  return <div className="sl-progress">
    <progress className={orange ? "sl-orange" : ""} aria-label={label} value={percent} max={100} />
    <strong>{percent}%</strong>
  </div>;
}

export function BarChart({ points, unit, wholeNumbers = false, showValues = false, showUnit = false }) {
  const values = points.map((point) => point.value);
  const peak = Math.max(1, ...values);
  const max = wholeNumbers ? Math.ceil(peak / 4) * 4 : peak;
  return <div className="sl-chart" aria-label={unit}>
    <div className="sl-chart-scale" aria-hidden="true">
      {[1, 0.75, 0.5, 0.25, 0].map((value) => <span key={value}>{formatNumber(max * value)}{showUnit && value === 1 ? ` ${unit}` : ""}</span>)}
    </div>
    <div className="sl-chart-bars" style={{ "--bars": points.length }}>
      {points.map(({ label, detail = label, value }, index) => (
        <div key={index} className="sl-chart-column" aria-label={`${detail}: ${formatNumber(value)} ${unit}`}>
          <div className="sl-chart-track">
            <div style={{ height: `${value / max * 100}%` }} title={`${detail}: ${formatNumber(value)} ${unit}`}>
              {showValues && <span className="sl-chart-value" aria-hidden="true">{formatNumber(value)}</span>}
            </div>
          </div>
          <small>{label}</small>
        </div>
      ))}
    </div>
  </div>;
}
