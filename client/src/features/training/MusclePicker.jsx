import styles from "./MusclePicker.module.css";

const body = "M53 37 L53 46 Q38 47 28 56 L18 92 L11 132 Q9 143 15 145 Q21 148 24 136 L34 103 L42 79 L40 122 L41 143 L37 193 L33 225 L47 225 L54 194 L60 152 L62 152 L68 194 L75 225 L89 225 L85 193 L81 143 L82 122 L80 79 L88 103 L98 136 Q101 148 107 145 Q113 143 111 132 L104 92 L94 56 Q84 47 69 46 L69 37 Z";
const arms = "M33 73 L41 77 L33 101 L23 99 Z M89 73 L81 77 L89 101 L99 99 Z";
const shoulders = "M30 56 Q33 51 42 50 L45 63 L39 75 L25 72 Z M92 56 Q89 51 80 50 L77 63 L83 75 L97 72 Z";
const legs = "M42 138 L58 146 L52 181 L40 179 Z M80 138 L64 146 L70 181 L82 179 Z M40 185 L51 187 L45 216 L35 216 Z M82 185 L71 187 L77 216 L87 216 Z";
const views = [
  { label: "Спереди", regions: {
    "Плечи": shoulders, "Бицепс": arms, "Мышцы ног": legs,
    "Грудные мышцы": "M47 54 L59 53 L59 75 Q50 77 43 71 Z M75 54 L63 53 L63 75 Q72 77 79 71 Z",
    "Мышцы кора": "M45 79 Q61 85 77 79 L79 118 L61 132 L43 118 Z"
  } },
  { label: "Сзади", regions: {
    "Плечи": shoulders, "Трицепс": arms, "Мышцы ног": legs,
    "Мышцы спины": "M46 51 Q61 55 76 51 L80 77 L77 112 Q61 122 45 112 L42 77 Z",
    "Ягодичные мышцы": "M43 118 Q53 122 59 123 L59 142 Q51 146 41 137 Z M79 118 Q69 122 63 123 L63 142 Q71 146 81 137 Z"
  } }
];

export function MuscleFigures({ regionProps, compact = false, figures = views }) {
  return <div className={`${styles.figures} ${compact ? styles.compactFigures : ""}`} aria-hidden="true">
    {figures.map(({ label, regions }) => <figure key={label}>
      <svg viewBox="0 0 122 229">
        <ellipse cx="61" cy="23" rx="14" ry="18" className={styles.body} />
        <path d={body} className={styles.body} />
        {Object.entries(regions).map(([name, path]) =>
          <path key={name} d={path} className={styles.region} {...regionProps(name)}><title>{name}</title></path>
        )}
      </svg>
      {label && <figcaption>{label}</figcaption>}
    </figure>)}
  </div>;
}

export function MusclePicker({ groups, selected, onChange, label = "Целевые группы мышц", compact = false }) {
  const byName = new Map(groups.map((group) => [group.name, group]));
  function toggle(id) {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  }
  return <fieldset className={styles.picker}>
    <legend>{label}</legend>
    <MuscleFigures compact={compact} regionProps={(name) => {
      const group = byName.get(name);
      return group ? { "data-selected": selected.includes(group.id), onClick: () => toggle(group.id) } : {};
    }} />
    <div className={styles.labels}>
      {groups.map(({ id, name }) => <button key={id} type="button" aria-pressed={selected.includes(id)}
        onClick={() => toggle(id)}>{name}</button>)}
    </div>
  </fieldset>;
}
