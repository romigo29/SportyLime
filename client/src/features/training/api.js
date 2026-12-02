import { useCallback, useEffect, useRef, useState } from "react";
import { getAccessToken } from "../auth/AuthContext.jsx";
import { apiRequest } from "../../services/http.js";

export const trainingRequest = (path, options) => apiRequest(path, { ...options, token: getAccessToken() });

export function useQuery(path, request = trainingRequest) {
  const [version, refresh] = useState(0);
  const [result, setResult] = useState({});
  const reload = useCallback(() => refresh((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, data, version }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ path, error: error.message, version }); });
    return () => controller.abort();
  }, [path, request, version]);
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
