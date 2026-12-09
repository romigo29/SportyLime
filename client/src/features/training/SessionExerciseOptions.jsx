import { useState } from "react";
import { useQuery } from "./api.js";
import { EquipmentRecognition } from "./EquipmentRecognition.jsx";
import { ExercisePreview } from "./ExercisePreview.jsx";
import { Button, Card, QueryState } from "./ui.jsx";

export function SessionExerciseMenu({ name, disabled, canRemove, canAddSet, canRemoveSet, onReplace, onRemove, onAddSet, onRemoveSet }) {
  const [open, setOpen] = useState(false);
  function choose(action) {
    setOpen(false);
    action();
  }
  return <div className="sl-session-menu" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (event.key === "Escape") {
      setOpen(false);
      event.currentTarget.querySelector("button")?.focus();
    }
  }}>
    <Button variant="quiet" disabled={disabled}
      aria-label={`Действия: ${name}`} aria-expanded={open} onClick={() => setOpen(!open)}>⋮</Button>
    {open && <div className="sl-session-menu-options">
      <Button variant="quiet" onClick={() => choose(onReplace)}>Заменить упражнение</Button>
      <Button variant="quiet" disabled={!canAddSet} onClick={() => choose(onAddSet)}>Добавить подход</Button>
      <Button variant="quiet" disabled={!canRemoveSet} onClick={() => choose(onRemoveSet)}>Удалить подход</Button>
      <Button variant="quiet" disabled={!canRemove} onClick={() => choose(onRemove)}>Убрать упражнение</Button>
    </div>}
  </div>;
}

export function SessionExerciseReplacement({ exercise, busy, onClose, onReplace }) {
  const catalog = useQuery("/catalog");
  const [available, setAvailable] = useState([]);
  const [mode, setMode] = useState("list");
  const muscles = new Set(exercise.muscleGroups.map(({ muscleGroupId }) => muscleGroupId));
  const equipmentNames = new Map(catalog.data?.equipment.map(({ key, name }) => [key, name]));
  const matches = (item) => item.muscleGroups.filter(({ muscleGroupId }) => muscles.has(muscleGroupId));
  const candidates = (catalog.data?.exercises ?? []).filter((item) =>
    item.id !== exercise.id && matches(item).length &&
    (mode === "list" || (item.equipmentKeys ?? []).every((key) => available.includes(key))))
    .sort((a, b) => matches(b).length - matches(a).length ||
      Number(b.measurementType === exercise.measurementType) - Number(a.measurementType === exercise.measurementType));

  return <Card className="sl-stack sl-compact sl-tint">
    <div className="sl-row sl-between">
      <h3>Замена: {exercise.name}</h3>
      <Button variant="quiet" onClick={onClose} disabled={busy}>Закрыть замену</Button>
    </div>
    <QueryState query={catalog} />
    {catalog.data && <>
      <div className="sl-row" role="group" aria-label="Способ замены">
        <Button variant={mode === "list" ? "primary" : "secondary"} aria-pressed={mode === "list"}
          disabled={busy} onClick={() => setMode("list")}>Из списка упражнений</Button>
        <Button variant={mode !== "list" ? "primary" : "secondary"} aria-pressed={mode !== "list"}
          disabled={busy} onClick={() => setMode(available.length ? "photo" : "recognition")}>По фото оборудования</Button>
      </div>
      {mode === "recognition" && <EquipmentRecognition onClose={() => setMode(available.length ? "photo" : "list")}
        onConfirm={(key) => {
          setAvailable((current) => [...new Set([...current, key])]);
          setMode("photo");
        }} />}
      {mode === "photo" && <>
        <fieldset className="sl-fieldset"><legend>Доступное оборудование</legend>
          <div className="sl-row">{catalog.data.equipment.map(({ key, name }) =>
            <label key={key} className="sl-check"><input type="checkbox" checked={available.includes(key)} disabled={busy}
              onChange={(event) => setAvailable((current) => event.target.checked ? [...current, key] : current.filter((value) => value !== key))} />{name}</label>
          )}</div>
        </fieldset>
        <div><Button variant="secondary" disabled={busy} onClick={() => setMode("recognition")}>Распознать ещё одно фото</Button></div>
      </>}
      {mode !== "recognition" && (candidates.length ? <ul className="sl-exercise-tiles">{candidates.map((item) => <li key={item.id}>
        <ExercisePreview exercise={item} />
        <strong>{item.name}</strong>
        <span className="sl-muted">{matches(item).map(({ muscleGroup }) => muscleGroup.name).join(", ")}</span>
        <span className="sl-muted">{item.equipmentKeys?.length ?
          item.equipmentKeys.map((key) => equipmentNames.get(key) ?? key).join(", ") : "Без оборудования"}</span>
        <Button variant="secondary" disabled={busy} aria-label={`Заменить на: ${item.name}`}
          onClick={() => onReplace(item.id, mode === "list" ? item.equipmentKeys ?? [] : available)}>Выбрать</Button>
      </li>)}</ul> : <p className="sl-muted">{mode === "list" ? "В каталоге нет упражнений на те же мышцы." :
        "Среди доступного оборудования подходящих упражнений нет."}</p>)}
    </>}
  </Card>;
}
