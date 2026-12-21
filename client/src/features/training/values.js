const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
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

export function changeMonth(day, offset) {
  const date = new Date(day + "T12:00");
  const originalDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(originalDay, lastDay));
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
export const formatDuration = (seconds) => [
  seconds >= 60 ? `${Math.floor(seconds / 60)} мин` : "",
  seconds % 60 || seconds < 60 ? `${seconds % 60} с` : ""
].filter(Boolean).join(" ");
export const optionalNumber = (value) => value === "" || value == null ? null : Number(value);
