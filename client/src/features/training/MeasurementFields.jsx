import { useRef, useState } from "react";
import { MuscleFigures } from "./MusclePicker.jsx";
import { Button, Field } from "./ui.jsx";

const measurementRegions = [{
  label: "",
  regions: {
    "Обхват груди": "M44 59 Q61 64 78 59 L81 77 Q61 86 41 77 Z",
    "Обхват талии": "M43 94 Q61 101 79 94 L80 110 Q61 119 42 110 Z",
    "Обхват бедер": "M42 119 Q61 127 80 119 L80 138 Q61 149 42 138 Z"
  }
}];

export function MeasurementFields({ types, values, onChange }) {
  const [selected, setSelected] = useState(null);
  const inputs = useRef({});
  const byName = new Map(types.map((type) => [type.name.replaceAll("ё", "е"), type]));
  const hasRegions = Object.keys(measurementRegions[0].regions).some((name) => byName.has(name));
  const focusMetric = (id) => inputs.current[id]?.focus();

  return <div className={hasRegions ? "sl-measurement-layout" : "sl-stack sl-compact"}>
    {hasRegions && <div className="sl-measurement-figure sl-stack sl-compact">
      <MuscleFigures compact figures={measurementRegions} regionProps={(name) => {
        const type = byName.get(name);
        return type ? { "data-selected": selected === type.id, onClick: () => focusMetric(type.id) } : {};
      }} />
      <div className="sl-row" aria-label="Перейти к показателю">
        {Object.keys(measurementRegions[0].regions).map((name) => {
          const type = byName.get(name);
          return type && <Button key={type.id} variant="quiet" aria-pressed={selected === type.id}
            onClick={() => focusMetric(type.id)}>{type.name}</Button>;
        })}
      </div>
    </div>}
    <div className="sl-fields">{types.map(({ id, name, unit }) =>
      <Field key={id} label={`${name}, ${unit}`}>
        <input ref={(element) => { inputs.current[id] = element; }} type="number" min="0.01"
          max={unit === "%" ? 100 : 1000} step="0.01" value={values[id] ?? ""}
          onFocus={() => setSelected(id)} onChange={(event) => onChange(id, event.target.value)} />
      </Field>
    )}</div>
  </div>;
}
