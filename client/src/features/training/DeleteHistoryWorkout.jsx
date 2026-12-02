import { trainingRequest, useAction } from "./api.js";
import { Button, ErrorMessage } from "./ui.jsx";

export function DeleteHistoryWorkout({ id, title, onDelete }) {
  const action = useAction();
  return <>
    <Button variant="danger" disabled={action.busy} onClick={() => {
      if (!window.confirm(`Удалить «${title}» из истории? Результаты больше не будут учитываться в статистике.`)) return;
      action.run(async () => {
        await trainingRequest(`/sessions/${id}`, { method: "DELETE" });
        onDelete(id);
      });
    }}>{action.busy ? "Удаляем…" : "Удалить из истории"}</Button>
    <ErrorMessage message={action.error} />
  </>;
}
