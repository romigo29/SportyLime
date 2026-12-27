import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import sharp from "sharp";

const runId = `qa-${randomUUID()}`;
const password = "SportyTest42";
const preferences = {
  experienceLevel: "beginner", trainingLocation: "both", primaryGoal: "fitness",
  preferredSessionsPerWeek: 3, preferredDurationMinutes: 60, trainingTypes: ["functional"]
};
const hour = 3600_000;
const day = 24 * hour;
let prisma, api, model, base, client, admin, other, exercise, metric, group;
let modelKey, modelRequest;

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

function close(server) {
  if (!server?.listening) return;
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

const email = (label) => `${runId}-${label}@example.test`;
const registration = (label) => ({ firstName: "Тест", email: email(label), password });
const dateIn = (offset) => new Date(Date.now() + offset).toISOString();

async function request(path, { status = 200, method = "GET", token, body } = {}) {
  const form = body instanceof FormData;
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !form ? { "Content-Type": "application/json" } : {})
    },
    body: form ? body : body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000)
  });
  const data = await res.json();
  assert.equal(res.status, status, `${method} ${path}: ${data.error ?? res.status}`);
  return data;
}

async function login(account, expected = 200) {
  return request("/auth/login", { method: "POST", status: expected, body: account });
}

async function plan(title, token = client.token) {
  return request("/workouts", {
    token, method: "POST", status: 201,
    body: { title: `${runId} ${title}`, exercises: [{ exerciseId: exercise.id, sets: [{ reps: 8 }, { reps: 10 }] }] }
  });
}

async function start(title) {
  const workout = await plan(title);
  return request(`/workouts/${workout.id}/start`, { token: client.token, method: "POST" });
}

function finish(session, reps = 8, status = 200) {
  return request(`/sessions/${session.id}/finish`, {
    token: client.token, status, method: "POST",
    body: { feeling: 4, exercises: [{ id: session.sessionExercises[0].id, sets: [{ setNumber: 1, reps }] }] }
  });
}

function photo(bytes, type = "image/png") {
  const form = new FormData();
  form.set("image", new Blob([bytes], { type }), "equipment.png");
  return form;
}

before(async () => {
  const database = new URL(process.env.SPORTYLIME_TEST_DATABASE_URL ?? "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(database.hostname) || database.pathname !== "/sportylime_test") {
    throw new Error("Use an isolated local database named sportylime_test via SPORTYLIME_TEST_DATABASE_URL");
  }
  model = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    modelRequest = { path: req.url, body: JSON.parse(Buffer.concat(chunks).toString()) };
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ message: { content: JSON.stringify({ equipmentKeys: [modelKey] }) } }));
  });
  Object.assign(process.env, {
    DATABASE_URL: database.href, NODE_ENV: "test", JWT_SECRET: randomUUID(),
    OLLAMA_BASE_URL: await listen(model), OLLAMA_TIMEOUT_MS: "2000"
  });
  const [{ app }, databaseModule] = await Promise.all([import("../src/app.js"), import("../src/lib/prisma.js")]);
  prisma = databaseModule.prisma;
  api = createServer(app);
  base = await listen(api);

  const hash = await bcrypt.hash(password, 4);
  async function fixture(label, role) {
    const account = await prisma.user.create({ data: {
      email: email(label), firstName: "Тест", lastName: "", passwordHash: hash, role, status: "active",
      profile: { create: preferences }
    } });
    const result = await login({ email: account.email, password });
    return { ...result.user, token: result.token };
  }
  client = await fixture("client", "client");
  admin = await fixture("admin", "admin");
  other = await fixture("other", "client");
  const catalog = await request("/catalog", { token: client.token });
  exercise = catalog.exercises.find((item) => item.measurementType === "reps" && item.muscleGroups.length);
  assert.ok(exercise, "The migrated catalog must contain a repetitions exercise");
  group = exercise.muscleGroups[0].muscleGroup;
  metric = catalog.metricTypes.find((item) => item.name === "Масса тела");
  modelKey = catalog.equipment[0]?.key;
  assert.ok(metric && modelKey, "The migrated measurements and equipment catalogs are required");
});

after(async () => {
  try {
    await close(api);
    await close(model);
    if (prisma) {
      await prisma.user.deleteMany({ where: { email: { startsWith: `${runId}-`, endsWith: "@example.test" } } });
      await prisma.workoutTemplate.deleteMany({ where: { title: { startsWith: `${runId} ` } } });
      await prisma.exercise.deleteMany({ where: { name: { startsWith: `${runId} ` } } });
    }
  } finally {
    await prisma?.$disconnect();
  }
});

test("T01 health checks the PostgreSQL connection", async () => {
  assert.equal((await request("/health")).database, "connected");
});

test("T02 registration stores a bcrypt hash and returns an onboarding token", async () => {
  const body = registration("register");
  const data = await request("/auth/register", { method: "POST", body, status: 201 });
  assert.equal(data.user.status, "onboarding");
  assert.ok(data.onboardingToken);
  assert.equal(data.user.passwordHash, undefined);
  const record = await prisma.user.findUniqueOrThrow({ where: { email: body.email } });
  assert.notEqual(record.passwordHash, password);
  assert.ok(await bcrypt.compare(password, record.passwordHash));
});

test("T03 duplicate registration is rejected", async () => {
  const body = registration("duplicate");
  await request("/auth/register", { method: "POST", body, status: 201 });
  await request("/auth/register", { method: "POST", body, status: 409 });
});

test("T04 onboarding activates the profile and saves the initial weight", async () => {
  const body = registration("onboarding");
  const pending = await request("/auth/register", { method: "POST", body, status: 201 });
  await request("/profile", { token: pending.onboardingToken, status: 401 });
  await request("/auth/profile", { method: "POST", token: pending.onboardingToken, status: 400,
    body: { ...preferences, weightKg: 0.01 } });
  const result = await request("/auth/profile", { method: "POST", token: pending.onboardingToken,
    body: { ...preferences, weightKg: 72 } });
  assert.equal(result.user.status, "active");
  assert.equal((await request("/profile", { token: result.token })).weightKg, 72);
});

test("T05 login verifies the password and returns an access token", async () => {
  await login({ email: client.email, password: "wrong-password" }, 401);
  const signedIn = await login({ email: client.email, password });
  assert.equal((await request("/auth/me", { token: signedIn.token })).user.id, client.id);
});

test("T06 guest and client cannot access administrative routes", async () => {
  await request("/profile", { status: 401 });
  await request("/admin", { token: client.token, status: 403 });
  await request("/admin", { token: admin.token });
});

test("T07 profile editing persists personal details, target muscles and weight", async () => {
  const body = { ...preferences, firstName: "Роман", lastName: "Тестов", email: client.email,
    weightKg: 74.5, targetMuscleGroupIds: [group.id] };
  await request("/profile", { token: client.token, method: "PUT", body });
  const { user, profile, weightKg } = await request("/profile", { token: client.token });
  assert.equal(user.firstName, body.firstName);
  assert.deepEqual(profile.targetMuscleGroupIds, body.targetMuscleGroupIds);
  assert.equal(weightKg, body.weightKg);
});

test("Profile measurements reuse history, persist both sides and skip unchanged values", async () => {
  const token = other.token;
  const catalog = await request("/catalog", { token });
  const waist = catalog.metricTypes.find(({ name }) => name === "Обхват талии");
  const initial = await request("/profile", { token });
  assert.equal(initial.bodyMeasurements.bicepsLeft, null);
  await request("/progress", { token, method: "POST", status: 201,
    body: { recordedAt: dateIn(-hour), values: [{ metricTypeId: waist.id, value: 81 }] } });
  assert.equal((await request("/profile", { token })).bodyMeasurements.waist, 81);
  const body = { ...preferences, firstName: other.firstName, lastName: "", email: other.email,
    bodyMeasurements: { bicepsLeft: 32, bicepsRight: 33.25, hips: 104 } };
  const options = { token, method: "PUT", body };
  const { bodyMeasurements } = await request("/profile", options);
  assert.equal(bodyMeasurements.bicepsLeft, 32);
  assert.equal(bodyMeasurements.bicepsRight, 33.25);
  assert.equal(bodyMeasurements.hips, 104);
  assert.equal(bodyMeasurements.waist, 81);
  assert.equal(bodyMeasurements.chest, null);
  assert.deepEqual((await request("/profile", { token })).bodyMeasurements, bodyMeasurements);
  await request("/profile", options);
  const progress = await request("/progress", { token });
  assert.equal(progress.measurements.length, 2);
  assert.equal(progress.measurements[0].values.length, 3);
  await request("/profile", { ...options, status: 400,
    body: { ...body, bodyMeasurements: { calvesLeft: -1 } } });
});

test("T08 goals can be created, updated, listed and archived", async () => {
  const body = { title: "Тренироваться регулярно", goalType: "weekly", targetValue: 3, startDate: dateIn(-day).slice(0, 10) };
  const goal = await request("/goals", { token: client.token, method: "POST", body, status: 201 });
  await request(`/goals/${goal.id}`, { token: client.token, method: "PUT", body: { ...body, targetValue: 4 } });
  const listed = (await request("/goals", { token: client.token })).find((item) => item.id === goal.id);
  assert.equal(Number(listed.targetValue), 4);
  assert.equal(typeof listed.percent, "number");
  await request(`/goals/${goal.id}`, { token: client.token, method: "DELETE" });
  assert.ok(!(await request("/goals", { token: client.token })).some((item) => item.id === goal.id));
});

test("T09 catalog includes instructions, measurement types and ordered media", async () => {
  const catalog = await request("/catalog", { token: client.token });
  assert.ok(catalog.muscleGroups.length && catalog.equipment.length);
  assert.ok(catalog.exercises.some(({ instructions, media }) => instructions && media.length));
  for (const item of catalog.exercises) {
    assert.ok(item.measurementType && Array.isArray(item.equipmentKeys));
    const order = item.media.map((media) => media.sortOrder);
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  }
});

test("T10 the equipment endpoint prepares the photo and maps an Ollama response to catalog codes", async () => {
  const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "white" } }).png().toBuffer();
  const result = await request("/equipment/recognize", { token: client.token, method: "POST", body: photo(png) });
  assert.ok(result.candidates.some(({ key, name }) => key === modelKey && name));
  assert.equal(result.source, "model");
  assert.equal(modelRequest.path, "/api/chat");
  assert.ok(Buffer.from(modelRequest.body.messages[1].images[0], "base64").subarray(0, 3).equals(Buffer.from([255, 216, 255])));
  const previous = modelRequest;
  const cached = await request("/equipment/recognize", { token: client.token, method: "POST", body: photo(png) });
  assert.equal(cached.source, "cache");
  assert.equal(modelRequest, previous);
  const fresh = await request("/equipment/recognize?fresh=true", { token: client.token, method: "POST", body: photo(png) });
  assert.equal(fresh.source, "model");
  assert.notEqual(modelRequest, previous);
});

test("T11 unsupported image bytes are rejected before reaching Ollama", async () => {
  const previous = modelRequest;
  await request("/equipment/recognize", { token: client.token, method: "POST", body: photo("not a PNG"), status: 415 });
  assert.equal(modelRequest, previous);
});

test("T12 workout creation persists individual set parameters", async () => {
  const workout = await plan("creation");
  assert.deepEqual(workout.workoutExercises[0].plannedSetDetails.map(({ reps }) => reps), [8, 10]);
  assert.ok((await request("/workouts", { token: client.token })).some(({ id }) => id === workout.id));
});

test("T13 only the owner can edit a workout", async () => {
  const workout = await plan("editing");
  const body = { title: "Обновлённый план", exercises: [{ exerciseId: exercise.id, sets: [{ reps: 12 }] }] };
  await request(`/workouts/${workout.id}`, { token: other.token, method: "PUT", body, status: 404 });
  const updated = await request(`/workouts/${workout.id}`, { token: client.token, method: "PUT", body });
  assert.equal(updated.title, body.title);
  assert.equal(updated.workoutExercises[0].plannedSets, 1);
});

test("T14 dashboard returns the nearest training and a seven-day summary", async () => {
  const workout = await plan("dashboard");
  const item = await request("/schedule", { token: client.token, method: "POST", status: 201,
    body: { workoutId: workout.id, scheduledAt: dateIn(hour) } });
  const stats = await request("/dashboard?timeZone=Europe%2FMinsk", { token: client.token });
  assert.equal(stats.next.id, item.id);
  assert.equal(stats.days.length, 7);
  assert.equal(stats.weeklyTarget, preferences.preferredSessionsPerWeek);
  await request(`/schedule/${item.id}`, { token: client.token, method: "DELETE" });
});

test("T15 users can save a recommended program without duplicate active copies", async () => {
  const [template] = await request("/recommendations", { token: client.token });
  assert.ok(template?.key && template.exercises.length);
  const options = { token: client.token, method: "POST", status: 201 };
  const first = await request(`/recommendations/${template.key}`, options);
  const second = await request(`/recommendations/${template.key}`, options);
  assert.equal(first.templateKey, template.key);
  assert.equal(first.id, second.id);
});

test("Gym-only strength settings exclude home and cardio templates", async () => {
  const account = registration("gym-strength");
  const pending = await request("/auth/register", { method: "POST", body: account, status: 201 });
  const result = await request("/auth/profile", {
    token: pending.onboardingToken, method: "POST",
    body: { ...preferences, trainingLocation: "gym", trainingTypes: ["strength"] }
  });
  const options = { token: result.token };
  for (const path of ["/recommendations", "/workouts/week"]) {
    const templates = await request(path, options);
    assert.equal(templates[0].location, "gym");
    assert.ok(templates.every(({ location, type }) => location !== "home" && type === "strength"));
  }
  await request("/profile", {
    ...options, method: "PUT",
    body: { ...preferences, firstName: account.firstName, lastName: "", email: account.email,
      trainingLocation: "gym", trainingTypes: [] }
  });
  const unrestricted = await request("/workouts/week", options);
  assert.ok(unrestricted.some(({ type }) => type === "cardio"));
  assert.ok(unrestricted.every(({ key, location }) => key !== "home-start" && location !== "home"));
});

test("T16 a calendar event can be scheduled, moved, listed and cancelled", async () => {
  const workout = await plan("calendar");
  const scheduledAt = dateIn(4 * hour);
  const item = await request("/schedule", { token: client.token, method: "POST", status: 201,
    body: { workoutId: workout.id, scheduledAt } });
  const later = dateIn(5 * hour);
  const updated = await request(`/schedule/${item.id}`, { token: client.token, method: "PATCH", body: { scheduledAt: later } });
  assert.equal(updated.scheduledAt, later);
  assert.ok((await request("/schedule", { token: client.token })).some(({ id }) => id === item.id));
  assert.ok((await request(`/schedule/${item.id}`, { token: client.token, method: "DELETE" })).cancelledAt);
});

test("T17 a weekly plan is stored together with its calendar entries; duplicate times are rejected", async () => {
  const first = { title: `${runId} Week 1`, scheduledAt: dateIn(day), exercises: [{ exerciseId: exercise.id, sets: [{ reps: 9 }] }] };
  const second = { ...first, title: `${runId} Week 2`, scheduledAt: dateIn(2 * day) };
  const options = { token: client.token, method: "POST" };
  await request("/workouts/week", { ...options, status: 400, body: { sessions: [first, { ...second, scheduledAt: first.scheduledAt }] } });
  assert.ok(!(await request("/workouts", { token: client.token })).some(({ title }) => title === first.title));
  const saved = await request("/workouts/week", { ...options, status: 201, body: { sessions: [first, second] } });
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map(({ scheduledAt }) => scheduledAt), [first.scheduledAt, second.scheduledAt]);
});

test("T18 session start is repeatable and an active session can change sets", async () => {
  const workout = await plan("active session");
  const scheduled = await request("/schedule", { token: client.token, method: "POST", status: 201,
    body: { workoutId: workout.id, scheduledAt: dateIn(6 * hour) } });
  const route = `/schedule/${scheduled.id}/start`;
  const options = { token: client.token, method: "POST" };
  const first = await request(route, options);
  const second = await request(route, options);
  assert.equal(first.id, second.id);
  const item = first.sessionExercises[0];
  const changed = await request(`/sessions/${first.id}/exercises/${item.id}`, { token: client.token, method: "PATCH",
    body: { operation: "addSet", exerciseId: item.exerciseId, plannedSets: item.plannedSets } });
  assert.equal(changed.sessionExercises[0].plannedSets, item.plannedSets + 1);
  assert.equal((await request(`/sessions/${first.id}/cancel`, options)).status, "cancelled");
});

test("T19 a session requires a completed set and stores its result on finish", async () => {
  const session = await start("finish session");
  await request(`/sessions/${session.id}/finish`, { token: client.token, method: "POST", status: 400,
    body: { feeling: 4, exercises: [{ id: session.sessionExercises[0].id, sets: [] }] } });
  const result = await finish(session);
  assert.equal(result.status, "completed");
  assert.equal(result.sessionExercises[0].setResults[0].reps, 8);
});

test("T20 history shows the result and muscle load and hides a deleted session", async () => {
  const session = await finish(await start("history"));
  const detail = await request(`/sessions/${session.id}`, { token: client.token });
  assert.ok(detail.muscleLoad.some(({ sets }) => sets === 1));
  const history = () => request("/history", { token: client.token });
  assert.ok((await history()).some(({ id, sets }) => id === session.id && sets === 1));
  await request(`/sessions/${session.id}`, { token: client.token, method: "DELETE" });
  assert.ok(!(await history()).some(({ id }) => id === session.id));
});

test("T21 a measurement and training progress appear in the report", async () => {
  const session = await finish(await start("progress"), 13);
  const options = { token: client.token, method: "POST" };
  const values = [{ metricTypeId: metric.id, value: 76 }];
  await request("/progress", { ...options, status: 400, body: { values: [...values, ...values] } });
  const stored = await request("/progress", { ...options, status: 201, body: { values } });
  const progress = await request("/progress", { token: client.token });
  assert.ok(progress.measurements.some(({ id, values: data }) => id === stored.id && Number(data[0].value) === 76));
  assert.ok(progress.summary.count >= 1);
  assert.ok(progress.personalRecords.some(({ id, value, date }) => id === exercise.id && value === 13 && date === session.endedAt));
});

test("Measurement history respects both period boundaries and account ownership", async () => {
  const from = dateIn(-89 * day);
  const to = dateIn(-day);
  const values = [{ metricTypeId: metric.id, value: 81 }];
  const add = (recordedAt, token = client.token) => request("/progress", {
    token, method: "POST", status: 201, body: { recordedAt, values }
  });
  const [older, first, last, excluded, privateRecord] = await Promise.all([
    add(dateIn(-100 * day)), add(from), add(dateIn(-2 * day)), add(to), add(dateIn(-2 * day), other.token)
  ]);
  const path = "/progress/measurements?" + new URLSearchParams({ from, to });
  await request(path, { status: 401 });
  const records = await request(path, { token: client.token });
  assert.deepEqual(records.map(({ id }) => id), [last.id, first.id]);
  assert.ok(records.every(({ values: items }) => items[0].metricType.unit === "кг"));
  const wide = "/progress/measurements?" + new URLSearchParams({ from: dateIn(-365 * day), to });
  const all = await request(wide, { token: client.token });
  assert.ok(all.some(({ id }) => id === older.id));
  assert.ok(all.every(({ id }) => id !== excluded.id && id !== privateRecord.id));
});

test("Measurements enforce weight limits and can be edited or deleted only by their owner", async () => {
  const token = client.token;
  const body = (value) => ({ recordedAt: dateIn(-hour), values: [{ metricTypeId: metric.id, value }] });
  await request("/profile", { token, method: "PUT", status: 400, body: {
    ...preferences, firstName: client.firstName, lastName: "", email: client.email, weightKg: 0.01
  } });
  for (const value of [0.01, 19.99, 700.01]) {
    await request("/progress", { token, method: "POST", body: body(value), status: 400 });
  }
  const created = await request("/progress", { token, method: "POST", body: body(20), status: 201 });
  const path = `/progress/measurements/${created.id}`;
  await request(path, { token: other.token, method: "PUT", body: body(80), status: 404 });
  await request(path, { token: other.token, method: "DELETE", status: 404 });
  await request(path, { token, method: "PUT", body: body(0.01), status: 400 });
  await request(path, { token, method: "PUT", body: body(83.5) });
  const updated = (await request("/progress/measurements", { token })).find(({ id }) => id === created.id);
  assert.equal(Number(updated.values[0].value), 83.5);
  await request(path, { token, method: "DELETE" });
  assert.ok(!(await request("/progress/measurements", { token })).some(({ id }) => id === created.id));
});

test("A user can archive an owned workout while retaining its completed session", async () => {
  const workout = await plan("archive");
  const path = `/workouts/${workout.id}`;
  const session = await request(`${path}/start`, { token: client.token, method: "POST" });
  await finish(session);
  await request(path, { token: other.token, method: "DELETE", status: 404 });
  await request(path, { token: client.token, method: "DELETE" });
  assert.ok(!(await request("/workouts", { token: client.token })).some(({ id }) => id === workout.id));
  await request(`${path}/start`, { token: client.token, method: "POST", status: 404 });
  assert.ok((await request("/history", { token: client.token })).some(({ id }) => id === session.id));
});

test("T23 administrator creates, edits and logically deletes a user", async () => {
  const token = admin.token;
  const body = { ...registration("admin-managed"), lastName: "", role: "client", status: "active" };
  const user = await request("/admin/users", { token, method: "POST", body, status: 201 });
  const route = `/admin/users/${user.id}`;
  const updated = await request(route, { token, method: "PUT", body: { ...body, firstName: "Иван" } });
  assert.equal(updated.firstName, "Иван");
  const deleted = await request(route, { token, method: "DELETE" });
  assert.equal(deleted.status, "blocked");
  assert.ok((await prisma.user.findUniqueOrThrow({ where: { id: BigInt(user.id) } })).deletedAt);
  await request(`/admin/users/${admin.id}`, { token, method: "DELETE", status: 400 });
  const adminBody = { ...registration("deleted-admin"), lastName: "", role: "admin", status: "active" };
  const createdAdmin = await request("/admin/users", { token, method: "POST", body: adminBody, status: 201 });
  const beforeDeletion = await login({ email: adminBody.email, password });
  await request(`/admin/users/${createdAdmin.id}`, { token, method: "DELETE" });
  await login({ email: adminBody.email, password }, 401);
  await request("/admin", { token: beforeDeletion.token, status: 403 });
});

const exerciseInput = (name) => ({
  name: `${runId} ${name}`, description: "Описание упражнения", instructions: "Выполняйте движение плавно",
  difficulty: "beginner", measurementType: "reps", muscleGroupIds: [group.id], media: []
});

test("T24 administrator maintains and archives an exercise", async () => {
  const token = admin.token;
  const body = exerciseInput("catalog test");
  const item = await request("/admin/exercises", { token, method: "POST", body, status: 201 });
  const route = `/admin/exercises/${item.id}`;
  const changed = await request(route, { token, method: "PUT", body: { ...body, difficulty: "intermediate" } });
  assert.equal(changed.difficulty, "intermediate");
  assert.equal((await request(route, { token, method: "DELETE" })).status, "archived");
  assert.ok(!(await request("/catalog", { token: client.token })).exercises.some(({ id }) => id === item.id));
});

test("T25 administrator saves exercise instructions and replaces demonstrative material", async () => {
  const token = admin.token;
  const body = { ...exerciseInput("media test"), media: [{ mediaType: "image", url: "https://example.test/first.png" }] };
  const item = await request("/admin/exercises", { token, method: "POST", body, status: 201 });
  assert.equal(item.media[0].url, body.media[0].url);
  const local = { ...exerciseInput("local media test"), media: [{ mediaType: "image", url: "exercise-demos/exercisedb/barbell-bench-press.gif" }] };
  const localExercise = await request("/admin/exercises", { token, method: "POST", body: local, status: 201 });
  assert.equal(localExercise.media[0].url, "/" + local.media[0].url);
  const catalog = await request("/catalog", { token: client.token });
  assert.equal(catalog.exercises.find(({ id }) => id === localExercise.id).media[0].url, localExercise.media[0].url);
  const update = { ...body, instructions: "Новая инструкция", media: [{ mediaType: "video", url: "https://example.test/show.mp4", caption: "Техника" }] };
  const changed = await request(`/admin/exercises/${item.id}`, { token, method: "PUT", body: update });
  assert.equal(changed.instructions, update.instructions);
  assert.deepEqual(changed.media.map(({ url, caption }) => ({ url, caption })), update.media.map(({ url, caption }) => ({ url, caption })));
});

test("T26 administrator receives overview, demographic and activity reports", async () => {
  const token = admin.token;
  const report = await request("/admin", { token });
  assert.ok(report.users.length >= 3 && report.exercises.length > 0);
  assert.ok(report.stats.workouts >= 1 && report.stats.completed >= 1 && report.stats.measurements >= 1);
  const demographics = await request("/admin/statistics/demographics", { token });
  assert.ok(demographics.byAge.unknown.users >= 2 && demographics.bySex.unknown.users >= 2);
  const activity = await request("/admin/statistics/activity?period=7&timeZone=UTC", { token });
  assert.equal(activity.trend.length, 7);
  assert.ok(Array.isArray(activity.exercises));
});

test("T27 administrator creates and edits reusable workout templates", async () => {
  const token = admin.token;
  const body = { title: `${runId} Template`, level: "beginner", location: "both", type: "functional",
    goals: ["fitness"], minutes: 20, weekly: 3, exercises: [{ exerciseId: exercise.id, sets: [{ reps: 9 }] }] };
  const created = await request("/admin/templates", { token, method: "POST", status: 201, body });
  const update = { ...body, minutes: 25, exercises: [{ exerciseId: exercise.id, sets: [{ reps: 12 }] }] };
  const changed = await request(`/admin/templates/${created.key}`, { token, method: "PUT", body: update });
  assert.equal(changed.minutes, 25);
  assert.equal(changed.exercises[0].sets[0].reps, 12);
  await request(`/admin/templates/${created.key}`, { token: client.token, method: "DELETE", status: 403 });
  const copy = await prisma.workout.create({ data: { userId: BigInt(client.id), templateKey: created.key, title: `${runId} Copy` } });
  await request(`/admin/templates/${created.key}`, { token, method: "DELETE" });
  assert.equal((await prisma.workout.findUnique({ where: { id: copy.id } })).templateKey, null);
  assert.ok(!(await request("/admin", { token })).templates.some(({ key }) => key === created.key));
});
