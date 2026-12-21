import { createContext, useContext, useEffect, useRef, useState } from "react";
import { trainingRequest } from "./api.js";
import { Button, Card, ErrorMessage } from "./ui.jsx";

const acceptedFormats = "image/jpeg,image/png,.jpg,.jpeg,.png";
const EquipmentRecognitionContext = createContext(null);
const errorMessages = {
  413: "Размер фото должен быть до 5 МБ",
  502: "Получен некорректный ответ модели. Попробуйте ещё раз",
  504: "Распознавание заняло слишком много времени. Попробуйте другое фото или выберите оборудование в фильтре"
};

export function EquipmentRecognitionProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState(null);
  const [error, setError] = useState("");
  const [nemotronAvailable, setNemotronAvailable] = useState(null);
  const [provider, setProvider] = useState(null);
  const [cloudPhotoConfirmed, setCloudPhotoConfirmed] = useState(false);
  const [comparison, setComparison] = useState({});
  const request = useRef(null);
  const selectedProvider = provider ?? (nemotronAvailable ? "nemotron" : "ollama");

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    trainingRequest("/equipment/providers", { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setNemotronAvailable(result.nemotronAvailable); })
      .catch(() => { if (!controller.signal.aborted) setNemotronAvailable(false); });
    return () => controller.abort();
  }, [open]);

  function chooseProvider(value) {
    if (request.current) return;
    setProvider(value);
    setCandidates(null);
    setError("");
    setCloudPhotoConfirmed(false);
  }

  function choosePhoto(file) {
    if (!file || request.current) return;

    setCandidates(null);
    setComparison({});
    setCloudPhotoConfirmed(false);
    if (file.size > 5 * 1024 * 1024) {
      setPhoto(null);
      setError(errorMessages[413]);
      return;
    }
    setPhoto(file);
    setError("");
  }

  async function recognize() {
    if (!photo || request.current || (selectedProvider === "nemotron" && !cloudPhotoConfirmed)) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setCandidates(null);

    const body = new FormData();
    body.append("image", photo);
    try {
      const query = new URLSearchParams({ provider: selectedProvider, cloudPhotoConfirmed: String(cloudPhotoConfirmed) });
      const result = await trainingRequest(`/equipment/recognize?${query}`, { method: "POST", body, signal: controller.signal });
      if (!controller.signal.aborted) {
        setCandidates(result.candidates);
        setComparison((previous) => ({ ...previous, [selectedProvider]: result }));
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessages[failure.status] ?? failure.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <EquipmentRecognitionContext.Provider value={{ open, setOpen, photo, busy, candidates, error, choosePhoto, recognize,
    nemotronAvailable, selectedProvider, chooseProvider, cloudPhotoConfirmed, setCloudPhotoConfirmed, comparison }}>
    {children}
  </EquipmentRecognitionContext.Provider>;
}

export function useEquipmentRecognition() {
  return useContext(EquipmentRecognitionContext);
}

export function EquipmentRecognition({ onConfirm }) {
  const { setOpen, photo, busy, candidates, error, choosePhoto, recognize,
    nemotronAvailable, selectedProvider, chooseProvider, cloudPhotoConfirmed, setCloudPhotoConfirmed, comparison } = useEquipmentRecognition();
  const [preview, setPreview] = useState("");
  const gallery = useRef(null);
  const camera = useRef(null);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function handlePhotoChange(event) {
    const file = event.target.files[0];
    event.target.value = "";
    choosePhoto(file);
  }

  function close() {
    setOpen(false);
  }

  return <Card className="sl-stack sl-compact">
    <div className="sl-row sl-between">
      <h2>Оборудование по фото</h2>
      <Button variant="quiet" onClick={close}>Закрыть</Button>
    </div>
    <label className="sl-field">
      <span>Модель распознавания</span>
      <select value={selectedProvider} disabled={busy || nemotronAvailable === null} onChange={(event) => chooseProvider(event.target.value)}>
        <option value="ollama">Qwen · локально</option>
        <option value="nemotron" disabled={!nemotronAvailable}>NVIDIA Nemotron · облако{nemotronAvailable === false ? " (не подключено)" : ""}</option>
      </select>
    </label>
    <div className="sl-row">
      <input type="file" hidden ref={gallery} accept={acceptedFormats} onChange={handlePhotoChange} />
      <input type="file" hidden ref={camera} accept={acceptedFormats} capture="environment" onChange={handlePhotoChange} />
      <Button variant="secondary" disabled={busy} onClick={() => gallery.current.click()}>Выбрать фото</Button>
      <div className="sl-equipment-camera">
        <Button variant="secondary" disabled={busy} onClick={() => camera.current.click()}>Сделать фото</Button>
      </div>
      <span className="sl-muted">JPEG или PNG, до 5 МБ</span>
    </div>
    {photo && preview && <img className="sl-equipment-preview" src={preview} alt="Фото для распознавания оборудования" />}
    {photo && selectedProvider === "nemotron" && <label className="sl-row">
      <input type="checkbox" checked={cloudPhotoConfirmed} disabled={busy} onChange={(event) => setCloudPhotoConfirmed(event.target.checked)} />
      <span>На фото только оборудование без людей и персональных данных. Фото будет отправлено во внешний сервис NVIDIA.</span>
    </label>}
    {photo && (!candidates || candidates.length === 0) && <div>
      <Button disabled={busy || nemotronAvailable === null || (selectedProvider === "nemotron" && !cloudPhotoConfirmed)} onClick={recognize}>Распознать</Button>
    </div>}
    {busy && <p className="sl-muted" role="status">{selectedProvider === "nemotron" ? "Распознаём оборудование в облаке…" : "Подготавливаем модель и распознаём оборудование…"}</p>}
    {Object.keys(comparison).length > 0 && <div className="sl-stack sl-compact">
      {Object.entries(comparison).map(([key, result]) => <p className="sl-muted" key={key}>
        {key === "nemotron" ? "NVIDIA Nemotron" : "Qwen"} · {result.candidates.map((item) => item.name).join(", ") || "Не распознано"} · {(result.durationMs / 1000).toFixed(1)} с
      </p>)}
    </div>}
    <ErrorMessage message={error} />
    {candidates?.length === 0 && <p role="status">Оборудование не распознано. Выберите другое фото или воспользуйтесь фильтром.</p>}
    {candidates?.length > 0 && <div className="sl-stack sl-compact">
      <p role="status">Подтвердите оборудование</p>
      <div className="sl-row">
        {candidates.map(({ key, name }) => <Button key={key} onClick={() => onConfirm(key)}>Выбрать «{name}»</Button>)}
        <Button variant="quiet" onClick={close}>Ни один вариант не подходит</Button>
      </div>
    </div>}
  </Card>;
}
