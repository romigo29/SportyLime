export function SessionMuscleLoad({ groups }) {
  if (!groups?.length) return <p className="sl-muted">Для выполненных упражнений группы мышц не указаны.</p>;
  const max = Math.max(...groups.map(({ sets }) => sets));
  return <ul className="sl-muscle-load" aria-label="Выполненные подходы по группам мышц">
    {groups.map(({ id, name, sets }) => <li key={id}>
      <div><span>{name}</span><strong>{sets}<span className="sl-visually-hidden"> подходов</span></strong></div>
      <span className="sl-muscle-track" aria-hidden="true"><i style={{ width: `${sets / max * 100}%` }} /></span>
    </li>)}
  </ul>;
}
