import { useCallback, useEffect, useRef, useState } from "react";
import { getAccessToken } from "../auth/AuthContext.jsx";
import { apiRequest } from "../../services/http.js";

export const trainingRequest = (path, options) => apiRequest(path, { ...options, token: getAccessToken() });

export function useQuery(path) {
  const [version, refresh] = useState(0);
  const [result, setResult] = useState({});
  const reload = useCallback(() => refresh((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    trainingRequest(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, data, version }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ path, error: error.message, version }); });
    return () => controller.abort();
  }, [path, version]);
  return { ...(result.path === path ? result : {}), loading: Boolean(path) && (result.path !== path || result.version !== version), reload };
}

export function useAction() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(failure.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export const zoneQuery = new URLSearchParams({ timeZone }).toString();

export function localDate(value = new Date()) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function changeDay(day, offset) {
  const date = new Date(`${day}T12:00`);
  date.setDate(date.getDate() + offset);
  return localDate(date);
}

export function dateTimeInput(value = new Date()) {
  const date = new Date(value);
  const time = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
  return `${localDate(date)}T${time}`;
}

export function periodQuery(from, to) {
  const query = new URLSearchParams({ timeZone });
  if (from) query.set("from", new Date(`${from}T00:00`).toISOString());
  if (to) query.set("to", new Date(`${changeDay(to, 1)}T00:00`).toISOString());
  return query.toString();
}

export const formatDate = (value, options = { dateStyle: "medium" }) => new Intl.DateTimeFormat("ru", options)
  .format(new Date(value.length === 10 ? `${value}T12:00` : value));
export const formatMoment = (value) => formatDate(value, { dateStyle: "medium", timeStyle: "short" });
export const formatNumber = (value) => new Intl.NumberFormat("ru", { maximumFractionDigits: 2 }).format(value);
export const optionalNumber = (value) => value === "" || value == null ? null : Number(value);
