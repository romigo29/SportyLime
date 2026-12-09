import { performance } from "node:perf_hooks";
import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const routes = ["/api/health", "/api/auth/me", "/api/catalog", "/api/dashboard", "/api/schedule", "/api/progress"];

function integer(name, fallback, min, max) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function baseUrl() {
  const url = new URL(process.env.LOAD_BASE_URL ?? "https://localhost:8443");
  if (!["http:", "https:"].includes(url.protocol) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("LOAD_BASE_URL must be the origin of a local HTTP or HTTPS instance");
  }
  return url.origin;
}

function round(value) {
  return Number(value.toFixed(2));
}

function summary(samples, elapsedSeconds) {
  const times = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  const failed = samples.filter(({ outcome }) => outcome !== "200").length;
  const statuses = {};
  for (const { outcome } of samples) statuses[outcome] = (statuses[outcome] ?? 0) + 1;
  const percentile = (fraction) => times.length ? round(times[Math.ceil(times.length * fraction) - 1]) : null;
  return {
    requests: times.length, succeeded: times.length - failed, failed,
    errorPercent: times.length ? round(100 * failed / times.length) : null,
    requestsPerSecond: round(times.length / elapsedSeconds),
    minMs: times.length ? round(times[0]) : null,
    meanMs: times.length ? round(times.reduce((sum, value) => sum + value, 0) / times.length) : null,
    p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99), maxMs: percentile(1), statuses
  };
}

export async function runLoad() {
  const origin = baseUrl();
  const users = integer("LOAD_VUS", 25, 1, 50);
  const durationSeconds = integer("LOAD_SECONDS", 60, 1, 120);
  const pauseMs = integer("LOAD_PAUSE_MS", 150, 25, 2000);
  const maxP95Ms = integer("LOAD_MAX_P95_MS", 500, 1, 5000);
  const maxErrorPercent = integer("LOAD_MAX_ERROR_PERCENT", 1, 0, 100);
  const timeoutMs = 5000;
  let token = process.env.LOAD_TOKEN;
  if (!token) {
    const email = process.env.LOAD_EMAIL;
    const password = process.env.LOAD_PASSWORD;
    if (!email || !password) throw new Error("Provide LOAD_TOKEN or LOAD_EMAIL and LOAD_PASSWORD for an active test client");
    const response = await fetch(`${origin}/api/auth/login`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password })
    });
    const data = await response.json();
    if (!response.ok || !data.token) throw new Error(`Load test login failed (HTTP ${response.status})`);
    token = data.token;
  }

  async function measure(path) {
    const started = performance.now();
    const signal = AbortSignal.timeout(timeoutMs);
    let outcome;
    try {
      const response = await fetch(`${origin}${path}`, {
        redirect: "error", signal,
        headers: path === "/api/health" ? {} : { Authorization: `Bearer ${token}` }
      });
      outcome = String(response.status);
      if (response.status === 200) {
        await response.json();
      } else {
        await response.body?.cancel();
      }
    } catch (error) {
      outcome = "network_error";
      if (signal.aborted) outcome = "timeout";
      if (error instanceof SyntaxError) outcome = "invalid_json";
    }
    return { outcome, ms: performance.now() - started };
  }

  for (const path of routes) {
    const result = await measure(path);
    if (result.outcome !== "200") throw new Error(`Warm-up failed: ${path} (${result.outcome})`);
  }
  const samples = new Map(routes.map((path) => [path, []]));
  const startedAt = new Date().toISOString();
  const start = performance.now();
  const end = start + durationSeconds * 1000;
  await Promise.all(Array.from({ length: users }, async (_, index) => {
    let turn = index;
    while (performance.now() < end) {
      const path = routes[turn++ % routes.length];
      samples.get(path).push(await measure(path));
      const remaining = end - performance.now();
      if (remaining > 0) await pause(Math.min(pauseMs, remaining));
    }
  }));

  const elapsedSeconds = (performance.now() - start) / 1000;
  const allSamples = [...samples.values()].flat();
  const total = summary(allSamples, elapsedSeconds);
  const passed = allSamples.length > 0 && total.p95Ms <= maxP95Ms &&
    total.failed / total.requests * 100 <= maxErrorPercent;
  return {
    startedAt, origin, users, durationSeconds, elapsedSeconds: round(elapsedSeconds), pauseMs, timeoutMs,
    thresholds: { maxP95Ms, maxErrorPercent }, passed, total,
    routes: Object.fromEntries([...samples.entries()].map(([path, rows]) => [path, summary(rows, elapsedSeconds)]))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await runLoad();
    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
