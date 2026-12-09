import { useState } from "react";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { levels, locations, primaryGoals, trainingTypes } from "./fields.jsx";
import { MuscleFigures } from "./MusclePicker.jsx";
import { Button, Field } from "./ui.jsx";
import styles from "./InteractiveProfileFields.module.css";

const goalDescriptions = {
  fitness: "Поддерживать форму и регулярно двигаться",
  strength: "Повышать силовые показатели",
  muscle: "Развивать мышцы и увеличивать объём",
  endurance: "Дольше выдерживать нагрузку",
  weight: "Поддерживать или изменить массу тела"
};
const experienceDescriptions = {
  beginner: "Начинаю или возвращаюсь после перерыва",
  intermediate: "Тренируюсь регулярно",
  advanced: "Уверенно составляю программу и подбираю нагрузку"
};
const durations = { 15: "15 мин", 30: "30 мин", 45: "45 мин", 60: "60 мин", 75: "1 ч 15 мин", 90: "1 ч 30 мин" };

function ChoiceGroup({ label, options, selected, onSelect, descriptions, cards = false }) {
  return <fieldset className={styles.choiceGroup}>
    <legend>{label}</legend>
    <div className={cards ? styles.goalCards : styles.choices}>
      {Object.entries(options).map(([key, title]) => <button key={key} type="button" className={styles.choice}
        aria-pressed={selected.includes(key)} onClick={() => onSelect(key)}>
        <strong>{title}</strong>
        {descriptions?.[key] && <span>{descriptions[key]}</span>}
      </button>)}
    </div>
  </fieldset>;
}

export function InteractiveProfilePreferences({ value, change }) {
  return <>
    <ChoiceGroup label="Основная цель" options={primaryGoals} selected={[value.primaryGoal]} cards
      descriptions={goalDescriptions} onSelect={(goal) => change("primaryGoal", goal)} />
    <ChoiceGroup label="Опыт тренировок" options={levels} selected={[value.experienceLevel]}
      descriptions={experienceDescriptions} onSelect={(level) => change("experienceLevel", level)} />
    <ChoiceGroup label="Место тренировок" options={locations} selected={[value.trainingLocation]}
      onSelect={(location) => change("trainingLocation", location)} />
    <ChoiceGroup label="Типы тренировок" options={trainingTypes} selected={value.trainingTypes}
      onSelect={(type) => change("trainingTypes", value.trainingTypes.includes(type) ?
        value.trainingTypes.filter((item) => item !== type) : [...value.trainingTypes, type])} />
  </>;
}

export function InteractiveProfileRhythm({ value, change }) {
  const frequency = value.preferredSessionsPerWeek;
  const [hoursInput, setHoursInput] = useState(String(Math.floor(value.preferredDurationMinutes / 60)));
  const [minutesInput, setMinutesInput] = useState(String(value.preferredDurationMinutes % 60));
  const duration = Number(hoursInput) * 60 + Number(minutesInput);
  const validDuration = validTime(hoursInput, minutesInput);
  const minutes = frequency * duration;
  const hours = Math.floor(minutes / 60);
  const total = [hours ? `${hours} ч` : "", minutes % 60 ? `${minutes % 60} мин` : ""].filter(Boolean).join(" ");
  function updateDuration(nextHours, nextMinutes) {
    setHoursInput(nextHours);
    setMinutesInput(nextMinutes);
    if (validTime(nextHours, nextMinutes)) change("preferredDurationMinutes", Number(nextHours) * 60 + Number(nextMinutes));
  }
  return <>
    <ChoiceGroup label="Тренировок в неделю" options={Object.fromEntries(Array.from({ length: 7 }, (_, index) => [index + 1, index + 1]))}
      selected={[String(frequency)]} onSelect={(count) => change("preferredSessionsPerWeek", Number(count))} />
    <div className="sl-stack sl-compact">
      <ChoiceGroup label="Длительность тренировки" options={durations}
        selected={validDuration ? [String(duration)] : []}
        onSelect={(item) => updateDuration(String(Math.floor(Number(item) / 60)), String(Number(item) % 60))} />
      <fieldset className={styles.choiceGroup}>
        <legend>Своё значение</legend>
        <div className="sl-fields">
          <Field label="Часы" type="number" min="0" max="3" required value={hoursInput}
            onChange={(event) => updateDuration(event.target.value, minutesInput)} />
          <Field label="Минуты" type="number" min={Number(hoursInput) === 0 ? 15 : 0}
            max={Number(hoursInput) === 3 ? 0 : 59} required value={minutesInput}
            onChange={(event) => updateDuration(hoursInput, event.target.value)} />
        </div>
      </fieldset>
    </div>
    <section className={styles.rhythm}>
      <h2>Недельная нагрузка</h2>
      <div className={styles.rhythmMarks} aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => <i key={index} data-selected={index < frequency} />)}
      </div>
      <p role="status">{validDuration ? `${frequency} × ${duration} мин · ${total} в неделю` :
        "Укажите длительность от 15 до 180 минут"}</p>
    </section>
  </>;
}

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

const circumferenceFields = [
  { label: "Обхват бицепса", key: "bicepsLeft", right: "bicepsRight", example: 33,
    hint: "Вокруг самой широкой части плеча." },
  { label: "Обхват груди", key: "chest", example: 96, hint: "Горизонтально по наиболее выступающей части груди." },
  { label: "Обхват талии", key: "waist", example: 90, hint: "Горизонтально по линии естественной талии." },
  { label: "Обхват спины", key: "back", example: 100, hint: "На уровне лопаток в верхней части спины." },
  { label: "Обхват ягодиц", key: "hips", example: 100, hint: "Горизонтально по наиболее выступающей части ягодиц." },
  { label: "Обхват квадрицепса", key: "quadricepsLeft", right: "quadricepsRight", example: 54,
    hint: "Вокруг верхней части бедра на уровне линии." },
  { label: "Обхват икры", key: "calvesLeft", right: "calvesRight", example: 36, hint: "Вокруг самой широкой части голени." }
];

export function ProfileMeasurements({ value, change, latest, edits, changeMeasurement, disabled }) {
  const [selected, setSelected] = useState(null);

  return <>
    <div className="sl-fields">
      <Field type="number" min="50" max="270" label="Рост, см" value={value.heightCm ?? ""}
        onFocus={() => setSelected(null)} onChange={(event) => change("heightCm", event.target.value)} />
      <Field type="number" min="0.01" max="700" step="0.01" label="Вес, кг" value={value.weightKg ?? ""}
        onFocus={() => setSelected(null)} onChange={(event) => change("weightKg", event.target.value)} />
    </div>
    {changeMeasurement && <>
      <p className="sl-muted">Показаны последние замеры в сантиметрах. Поля без истории заполнены примерными значениями.</p>
      <div className={styles.measurementsLayout}>
        <div className={styles.measurementGuide}>
          <MuscleFigures compact figures={circumferenceFigures}
            regionProps={(name) => ({ "data-selected": selected?.id === name })} />
          <p role="status">{selected ? <><strong>{selected.name}</strong><br />{selected.hint}</> :
            "Выберите поле обхвата, чтобы увидеть линию замера."}</p>
        </div>
        <div className="sl-fields">
          {circumferenceFields.flatMap(({ label, key, right, example, hint }) => {
            const input = (id, name, other, copyTo) => <Field key={id} type="number" min="0.01" max="1000" step="0.01"
              label={name + ", см"} disabled={disabled}
              value={edits[id] ?? latest[id] ?? latest[other] ?? example}
              onFocus={() => setSelected({ id, name, hint })}
              onChange={(event) => changeMeasurement(id, event.target.value, copyTo)} />;
            return right ? [input(key, label + " слева", right, right), input(right, label + " справа", key)] : input(key, label);
          })}
        </div>
      </div>
      <p className="sl-muted">Левый замер заполняет правый автоматически. Правое поле можно изменить вручную.</p>
    </>}
  </>;
}

export function matchingProfileExercises(catalog, muscles) {
  return catalog?.exercises.filter(({ muscleGroups }) =>
    muscleGroups.some(({ muscleGroup }) => muscles.includes(muscleGroup.id))) ?? [];
}

export function ProfileExerciseChoices({ exercises, chosen, onChange, disabled }) {
  return <section className="sl-stack sl-compact">
    <h2>Подходящие упражнения</h2>
    {exercises.length ? <ul className="sl-exercise-tiles">{exercises.map((exercise) => {
      const added = chosen.includes(exercise.id);
      return <li key={exercise.id}>
        <ExercisePreview exercise={exercise} />
        <strong>{exercise.name}</strong>
        <Button variant="secondary" aria-pressed={added} aria-label={`Включить в тренировку: ${exercise.name}`}
          disabled={disabled || (!added && chosen.length >= 30)}
          onClick={() => onChange(added ? chosen.filter((id) => id !== exercise.id) :
            [...chosen, exercise.id])}>{added ? "Добавлено ✓" : "Добавить"}</Button>
      </li>;
    })}</ul> : <p className="sl-muted">Для выбранных групп пока нет упражнений.</p>}
  </section>;
}

function validTime(hoursInput, minutesInput) {
  const hours = Number(hoursInput);
  const minutes = Number(minutesInput);
  const total = hours * 60 + minutes;
  return Boolean(hoursInput && minutesInput) && Number.isInteger(hours) && hours >= 0 &&
    Number.isInteger(minutes) && minutes >= 0 && minutes < 60 && total >= 15 && total <= 180;
}
