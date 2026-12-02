const API_URL = import.meta.env.VITE_API_URL ?? "/api";

export async function apiRequest(path, { body, method = "GET", token, signal } = {}) {
  const isFormData = body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    method,
    signal,
    headers: {
      ...(body && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: isFormData ? body : body ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? "Не удалось выполнить запрос");
    error.status = response.status;
    throw error;
  }

  return data;
}
