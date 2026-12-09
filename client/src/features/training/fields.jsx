import { formatNumber } from "./values.js";
import { Field } from "./ui.jsx";

export const levels = { beginner: "Новичок", intermediate: "Базовый", advanced: "Опытный" };
export const locations = { home: "Дома", gym: "В зале", both: "Дома и в зале" };
export const primaryGoals = { fitness: "Общая подготовка", strength: "Развитие силы", muscle: "Набор мышечной массы", endurance: "Выносливость", weight: "Контроль массы тела" };
export const trainingTypes = { strength: "Силовые", functional: "Функциональные", cardio: "Кардио", stretching: "Растяжка", hiit: "ХИИТ" };
export const measurementTypes = { reps: "Повторения", weight_reps: "Вес и повторения", reps_optional_weight: "Повторения с весом по выбору", duration: "Время", distance_duration: "Время и дистанция" };
export const profileDefaults = {
  experienceLevel: "beginner", trainingLocation: "home", preferredSessionsPerWeek: 3,
  preferredDurationMinutes: 45, primaryGoal: "fitness", trainingTypes: [], heightCm: ""
};

export const measures = {
  reps: { label: "Повторения", column: "Повт.", min: 1, max: 999, step: 1, required: true },
  weight: { label: "Вес, кг", min: 0, max: 9999, step: 0.01 },
  durationSeconds: { label: "Время, с", min: 1, max: 86400, step: 1, preset: 30, required: true },
  distanceMeters: { label: "Дистанция, м", column: "Дист., м", min: 0.01, max: 999999, step: 0.01 },
  restSeconds: { label: "Отдых, с", min: 0, max: 3600, step: 1, preset: 45 }
};

const measureKeys = {
  reps: ["reps"], weight_reps: ["weight", "reps"], reps_optional_weight: ["weight", "reps"], duration: ["durationSeconds"],
  distance_duration: ["durationSeconds", "distanceMeters"]
};

export const exerciseMeasures = (type) => measureKeys[type] ?? [];

export function plannedSetAt(row, index) {
  return row.plannedSetDetails?.[index] ?? {
    reps: row.plannedRepsBySet?.[index] ?? row.plannedReps,
    weight: row.plannedWeight,
    durationSeconds: row.plannedDurationSeconds,
    distanceMeters: row.plannedDistanceMeters,
    restSeconds: row.restSeconds
  };
}

export function ExerciseNumbers({ keys, values, change, hideLabels = false }) {
  return keys.map((key) => {
    const { label, min, max, step, required } = measures[key];
    return <Field key={key} type="number" {...{ label, min, max, step, required }} hideLabel={hideLabels}
      value={values[key] ?? ""} onChange={(event) => change(key, event.target.value)} />;
  });
}

export function PlannedExerciseNumbers({ row }) {
  const sets = Array.from({ length: row.plannedSets }, (_, index) => plannedSetAt(row, index));
  return exerciseMeasures(row.exercise.measurementType).map((key) => {
    const values = sets.map((set) => set[key] == null ? "—" : formatNumber(set[key]));
    if (!values.some((value) => value !== "—")) return null;
    return <span key={key}> · {measures[key].label} {new Set(values).size === 1 ? values[0] : values.join(" / ")}</span>;
  });
}

export function ExerciseTechnique({ exercise }) {
  return <div className="sl-stack sl-compact">
    <p>{exercise.description}</p><p>{exercise.instructions}</p>
    {exercise.media?.length > 0 && <div className="sl-media">{exercise.media.map((item) => (
      <figure key={item.id}>
        {item.mediaType === "image" ? <img src={item.url} alt={item.caption || exercise.name} loading="lazy" /> :
          /\.(mp4|webm|ogv)(\?|$)/i.test(item.url) ? (
            <video src={item.url} controls preload="metadata" aria-label={item.caption || exercise.name} />
          ) : <a href={item.url} target="_blank" rel="noreferrer">Открыть демонстрацию ↗</a>}
        {item.caption && item.caption !== "ExerciseDB · AscendAPI" && <figcaption>{item.caption}</figcaption>}
      </figure>
    ))}</div>}
  </div>;
}
