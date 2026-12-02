import { useState } from "react";
import { levels, locations, primaryGoals, ProfileMeasurements, trainingTypes } from "../../features/training/fields.jsx";
import { Field } from "../../features/training/ui.jsx";
import styles from "./ProfileSetupPage.module.css";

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

export function SetupPreferences({ value, change }) {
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

export function SetupRhythm({ value, change }) {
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
    <div className="sl-fields"><ProfileMeasurements value={value} change={change} onboarding /></div>
  </>;
}

function validTime(hoursInput, minutesInput) {
  const hours = Number(hoursInput);
  const minutes = Number(minutesInput);
  const total = hours * 60 + minutes;
  return Boolean(hoursInput && minutesInput) && Number.isInteger(hours) && hours >= 0 &&
    Number.isInteger(minutes) && minutes >= 0 && minutes < 60 && total >= 15 && total <= 180;
}
