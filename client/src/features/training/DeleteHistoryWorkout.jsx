import { useConfirm } from "../../components/Modal.jsx";
import { trainingRequest, useAction } from "./api.js";
import { Button, ErrorMessage } from "./ui.jsx";

export function DeleteHistoryWorkout({ id, title, onDelete }) {
  const action = useAction();
  const showConfirmation = useConfirm();
  return <>
    <Button variant="danger" disabled={action.busy} onClick={() => {
      showConfirmation({
        title: "Удалить тренировку из истории?",
        message: `«${title}». Результаты больше не будут учитываться в статистике.`,
        label: "Удалить из истории",
        onConfirm: () => action.run(async () => {
          await trainingRequest(`/sessions/${id}`, { method: "DELETE" });
          onDelete(id);
        })
      });
    }}>{action.busy ? "Удаляем…" : "Удалить из истории"}</Button>
    <ErrorMessage message={action.error} />
  </>;
}
