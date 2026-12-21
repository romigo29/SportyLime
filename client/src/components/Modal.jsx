import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import styles from "./Modal.module.css";

export function Modal({ title, message, dismiss, confirmation }) {
  const dialog = useRef(null);
  const titleId = useId();
  const messageId = useId();
  function close() {
    dialog.current.close();
    dismiss();
  }

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return createPortal(<dialog ref={dialog} className={styles.dialog}
    aria-labelledby={titleId} aria-describedby={messageId} onCancel={(event) => {
      event.preventDefault();
      close();
    }}>
    <h2 id={titleId}>{title}</h2>
    <p id={messageId}>{message}</p>
    <div className={styles.actions}>
      <button type="button" className={confirmation ? styles.secondary : styles.primary}
        onClick={close}>{confirmation ? "Отмена" : "Закрыть"}</button>
      {confirmation && <button type="button" className={styles.danger} onClick={() => {
        close();
        confirmation.action();
      }}>{confirmation.label}</button>}
    </div>
  </dialog>, document.body);
}

function ErrorDialog({ message }) {
  const [dismissed, setDismissed] = useState(false);
  return dismissed ? null : <Modal title="Ошибка" message={message} dismiss={() => setDismissed(true)} />;
}

export function ErrorMessage({ message }) {
  return message ? <ErrorDialog key={message} message={message} /> : null;
}

const ConfirmContext = createContext(null);

export function ConfirmationProvider({ children }) {
  const { key } = useLocation();
  const [request, setRequest] = useState(null);
  useEffect(() => {
    setRequest((current) => current?.locationKey === key ? current : null);
  }, [key]);
  const dismiss = () => setRequest(null);
  return <ConfirmContext.Provider value={(options) => setRequest({ ...options, locationKey: key })}>
    {children}
    {request?.locationKey === key && <Modal title={request.title} message={request.message} dismiss={dismiss}
      confirmation={{ label: request.label, action: request.onConfirm }} />}
  </ConfirmContext.Provider>;
}

export function useConfirm() {
  const showConfirmation = useContext(ConfirmContext);
  if (!showConfirmation) throw new Error("useConfirm must be used within ConfirmationProvider");
  return showConfirmation;
}
