import { useState } from "react";

export function ExercisePreview({ exercise }) {
  const [unavailable, setUnavailable] = useState([]);
  const image = exercise.media?.find(({ mediaType, url }) => mediaType === "image" && !unavailable.includes(url));
  return <figure className="sl-exercise-preview">
    {image ? <img src={image.url} alt={`Техника: ${exercise.name}`} loading="lazy"
      onError={() => setUnavailable((previous) => [...previous, image.url])} /> :
      <span className="sl-muted">Нет изображения</span>}
  </figure>;
}
