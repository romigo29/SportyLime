import { useRef, useState } from "react";
import { MuscleFigures } from "./MusclePicker.jsx";
import { Field } from "./ui.jsx";
import styles from "./MeasurementFields.module.css";

const waistBand = "M41 101 Q61 107 81 101 L81 106 Q61 112 41 106 Z";
const circumferenceFigures = [
  { label: "Спереди", regions: {
    bicepsLeft: "M85 83 L99 79 L101 84 L87 89 Z",
    bicepsRight: "M37 83 L23 79 L21 84 L35 89 Z",
    chest: "M42 70 Q61 76 80 70 L80 75 Q61 81 42 75 Z",
    waist: waistBand,
    quadricepsLeft: "M64 158 Q73 161 82 158 L83 163 Q74 167 65 163 Z",
    quadricepsRight: "M58 158 Q49 161 40 158 L39 163 Q48 167 57 163 Z"
  } },
  { label: "Сзади", regions: {
    waist: waistBand,
    back: "M42 67 Q61 62 80 67 L80 72 Q61 67 42 72 Z",
    hips: "M41 128 Q61 134 81 128 L81 133 Q61 139 41 133 Z",
    calvesLeft: "M36 197 Q45 200 53 198 L52 203 Q44 206 36 202 Z",
    calvesRight: "M86 197 Q77 200 69 198 L70 203 Q78 206 86 202 Z"
  } }
];

export const circumferenceGroups = [
  { label: "Обхват бицепса", example: 33, hint: "Вокруг самой широкой части плеча.",
    fields: [["bicepsLeft", "Обхват левого бицепса"], ["bicepsRight", "Обхват правого бицепса"]] },
  { label: "Обхват груди", example: 96, hint: "Горизонтально по наиболее выступающей части груди.",
    fields: [["chest", "Обхват груди"]] },
  { label: "Обхват талии", example: 90, hint: "Горизонтально по линии естественной талии.",
    fields: [["waist", "Обхват талии"]] },
  { label: "Обхват спины", example: 100, hint: "На уровне лопаток в верхней части спины.",
    fields: [["back", "Обхват спины"]] },
  { label: "Обхват ягодиц", example: 100, hint: "Горизонтально по наиболее выступающей части ягодиц.",
    fields: [["hips", "Обхват бедер"]] },
  { label: "Обхват квадрицепса", example: 54, hint: "Вокруг верхней части бедра на уровне линии.",
    fields: [["quadricepsLeft", "Обхват левого квадрицепса"], ["quadricepsRight", "Обхват правого квадрицепса"]] },
  { label: "Обхват икры", example: 36, hint: "Вокруг самой широкой части голени.",
    fields: [["calvesLeft", "Обхват левой икры"], ["calvesRight", "Обхват правой икры"]] }
];
const circumferenceNames = new Set(circumferenceGroups.flatMap(({ fields }) => fields.map(([, name]) => name)));

export function MeasurementFields({ types, latest, values, onChange, disabled }) {
  const [selected, setSelected] = useState(null);
  const manualRight = useRef(new Set());
  const body = latest.bodyMeasurements ?? {};
  const typesByName = new Map(types.map((type) => [type.name.replaceAll("ё", "е"), type]));

  return <div className={styles.measurementsLayout}>
    <div className={styles.measurementGuide}>
      <MuscleFigures compact figures={circumferenceFigures}
        regionProps={(name) => ({ "data-selected": selected?.key === name })} />
      {selected && <p role="status"><strong>{selected.label}</strong><br />{selected.hint}</p>}
    </div>
    <div className="sl-fields">
      {circumferenceGroups.flatMap(({ label, example, hint, fields }) => fields.map(([key, name], index) => {
        const type = typesByName.get(name);
        if (!type) return null;
        const [otherKey, otherName] = fields[1 - index] ?? [];
        const other = typesByName.get(otherName);
        const fieldLabel = fields.length === 1 ? label : label + (index === 0 ? " слева" : " справа");
        return <Field key={type.id} label={fieldLabel + ", см"} type="number" min="0.01" max="1000" step="0.01"
          disabled={disabled} value={values[type.id] ?? body[key] ?? body[otherKey] ?? example}
          onFocus={() => setSelected({ key, label: fieldLabel, hint })}
          onChange={(event) => {
            const value = event.target.value;
            if (index === 1) manualRight.current.add(type.id);
            const next = { [type.id]: value };
            if (index === 0 && other && !manualRight.current.has(other.id) &&
                (body[otherKey] == null || body[otherKey] === body[key])) {
              next[other.id] = value;
            }
            onChange(next);
          }} />;
      }))}
      {types.filter(({ name }) => !circumferenceNames.has(name.replaceAll("ё", "е"))).map(({ id, name, unit }) => {
        const weight = name === "Масса тела";
        return <Field key={id} label={name + ", " + unit} type="number" min={weight ? 20 : 0.01}
          max={unit === "%" ? 100 : weight ? 700 : 1000} step="0.01" disabled={disabled}
          value={values[id] ?? (weight && latest.weightKg >= 20 && latest.weightKg <= 700 ? latest.weightKg : "")}
          onFocus={() => setSelected(null)} onChange={(event) => onChange({ [id]: event.target.value })} />;
      })}
    </div>
  </div>;
}
