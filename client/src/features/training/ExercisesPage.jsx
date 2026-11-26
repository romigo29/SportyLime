import { useState } from "react";
import { useQuery } from "./api.js";
import { ExerciseTechnique, levels, measurementTypes } from "./fields.jsx";
import { Button, Card, Empty, Field, Options, PageHeader, QueryState, Status } from "./ui.jsx";

export function ExercisesPage() {
  const query = useQuery("/catalog");
  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState("");
  const [level, setLevel] = useState("");
  const exercises = query.data?.exercises.filter((exercise) => (
    exercise.name.toLocaleLowerCase("ru").includes(search.trim().toLocaleLowerCase("ru")) &&
    (!muscle || exercise.muscleGroups.some((item) => item.muscleGroup.id === muscle)) &&
    (!level || exercise.difficulty === level)
  ));
  return <div className="sl-stack">
    <PageHeader title="Упражнения" description="Каталог упражнений с техникой выполнения" />
    <QueryState query={query} />
    {query.data && <>
      <Card className="sl-fields">
        <Field label="Поиск" type="search" placeholder="Название упражнения" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Field label="Группа мышц"><Options options={{ "": "Все группы", ...Object.fromEntries(query.data.muscleGroups.map((item) => [item.id, item.name])) }}
          value={muscle} onChange={(event) => setMuscle(event.target.value)} /></Field>
        <Field label="Уровень"><Options options={{ "": "Любой уровень", ...levels }} value={level} onChange={(event) => setLevel(event.target.value)} /></Field>
      </Card>
      {!exercises.length && <Empty title="Упражнения не найдены"><p>Попробуйте поискать по другому названию или изменить фильтры.</p></Empty>}
      <div className="sl-grid">{exercises.map((exercise) => (
        <Card key={exercise.id} className="sl-stack sl-compact">
          <div className="sl-row sl-between"><h2>{exercise.name}</h2><Status>{levels[exercise.difficulty]}</Status></div>
          <p className="sl-muted">{exercise.muscleGroups.map(({ muscleGroup }) => muscleGroup.name).join(", ") || measurementTypes[exercise.measurementType]}</p>
          <details><summary>Техника выполнения</summary><ExerciseTechnique exercise={exercise} /></details>
          <div><Button variant="secondary" to={`/dashboard/workouts/new?exercise=${exercise.id}`}>Добавить в новую тренировку</Button></div>
        </Card>
      ))}</div>
    </>}
  </div>;
}
