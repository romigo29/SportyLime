import { MuscleFigures } from "./MusclePicker.jsx";

export function MuscleLoadMap({ groups, selectedId, onSelect }) {
  const byName = new Map(groups.map((group) => [group.name, group]));
  const select = (id) => onSelect(id === selectedId ? null : id);
  const maxActual = Math.max(1, ...groups.map(({ actual }) => actual));
  const scale = Math.max(1, ...groups.map(({ planned, actual }) => Math.max(planned, actual)));
  if (!groups.length) return <p className="sl-muted">Нет подходов с указанными группами мышц за этот период.</p>;
  return <div className="sl-stack sl-compact">
    <div className="sl-load-map">
      <MuscleFigures compact regionProps={(name) => {
        const group = byName.get(name);
        return {
          "data-load": Math.ceil((group?.actual ?? 0) / maxActual * 3),
          ...(onSelect && group && { "data-selected": group.id === selectedId, onClick: () => select(group.id) })
        };
      }} />
      <ul className="sl-load-comparison" aria-label="План и факт по группам мышц">
        {groups.map(({ id, name, actual, planned }) => <li key={id}>
          <div>
            {onSelect ? <button className="sl-load-select" type="button" aria-pressed={id === selectedId}
              onClick={() => select(id)}>{name}</button> : <strong>{name}</strong>}
            <span>{actual} факт / {planned} план</span>
          </div>
          <span className="sl-load-track" aria-hidden="true">
            <i style={{ width: `${planned / scale * 100}%` }} />
            <i style={{ width: `${actual / scale * 100}%` }} />
          </span>
        </li>)}
      </ul>
    </div>
    {onSelect && <p className="sl-muted">Выберите группу на силуэте или в списке, чтобы посмотреть упражнения.</p>}
    <p className="sl-muted">Цвет показывает число выполненных подходов относительно других групп. Один подход может учитываться в нескольких группах.</p>
  </div>;
}
