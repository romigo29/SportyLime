import { useEffect, useRef, useState } from "react";
import { trainingRequest } from "./api.js";
import { Button, Card, ErrorMessage } from "./ui.jsx";

const acceptedFormats = "image/jpeg,image/png,.jpg,.jpeg,.png";
const errorMessages = {
  413: "Размер фото должен быть до 5 МБ",
  502: "Получен некорректный ответ модели. Попробуйте ещё раз",
  503: "Распознавание сейчас недоступно. Выберите оборудование в фильтре",
  504: "Распознавание заняло слишком много времени. Попробуйте другое фото или выберите оборудование в фильтре"
};

export function EquipmentRecognition({ onConfirm, onClose }) {
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState(null);
  const [error, setError] = useState("");
  const gallery = useRef(null);
  const camera = useRef(null);
  const request = useRef(null);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => () => request.current?.abort(), []);

  function choosePhoto(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    setCandidates(null);
    setPreview("");
    if (file.size > 5 * 1024 * 1024) {
      setPhoto(null);
      setError(errorMessages[413]);
      return;
    }
    setPhoto(file);
    setError("");
  }

  async function recognize() {
    if (!photo || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setCandidates(null);

    const body = new FormData();
    body.append("image", photo);
    try {
      const result = await trainingRequest("/equipment/recognize", { method: "POST", body, signal: controller.signal });
      setCandidates(result.candidates);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessages[failure.status] ?? failure.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <Card className="sl-stack sl-compact">
    <div className="sl-row sl-between">
      <h2>Оборудование по фото</h2>
      <Button variant="quiet" onClick={onClose}>Закрыть</Button>
    </div>
    <div className="sl-row">
      <input type="file" hidden ref={gallery} accept={acceptedFormats} onChange={choosePhoto} />
      <input type="file" hidden ref={camera} accept={acceptedFormats} capture="environment" onChange={choosePhoto} />
      <Button variant="secondary" disabled={busy} onClick={() => gallery.current.click()}>Выбрать фото</Button>
      <div className="sl-equipment-camera">
        <Button variant="secondary" disabled={busy} onClick={() => camera.current.click()}>Сделать фото</Button>
      </div>
      <span className="sl-muted">JPEG или PNG, до 5 МБ</span>
    </div>
    {preview && <img className="sl-equipment-preview" src={preview} alt="Фото для распознавания оборудования" />}
    {photo && (!candidates || candidates.length === 0) && <div>
      <Button disabled={busy} onClick={recognize}>Распознать</Button>
    </div>}
    {busy && <p className="sl-muted" role="status">Распознаём оборудование…</p>}
    <ErrorMessage message={error} />
    {candidates?.length === 0 && <p role="status">Оборудование не распознано. Выберите другое фото или воспользуйтесь фильтром.</p>}
    {candidates?.length > 0 && <div className="sl-stack sl-compact">
      <p role="status">Подтвердите оборудование</p>
      <div className="sl-row">
        {candidates.map(({ key, name }) => <Button key={key} onClick={() => onConfirm(key)}>Выбрать «{name}»</Button>)}
        <Button variant="quiet" onClick={onClose}>Ни один вариант не подходит</Button>
      </div>
    </div>}
  </Card>;
}
