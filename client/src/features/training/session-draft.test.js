import assert from "node:assert/strict";
import { test } from "node:test";
import { changeDraftExercise, clearSessionDraft, readSessionDraft, writeSessionDraft } from "./session-draft.js";

test("unfinished workout restores rows, timestamps and form fields and clears on completion", () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key)
  };
  const session = { id: "10", sessionExercises: [{ id: "20", plannedSets: 3 }] };
  const row = { completed: true, completedAt: 123, values: { durationSeconds: "30" } };
  const draft = { feeling: "4", comment: "Тест", results: { 20: { 1: row, 3: row } } };
  writeSessionDraft(storage, "1", session, draft);
  assert.deepEqual(readSessionDraft(storage, "1", session), draft);
  assert.deepEqual(readSessionDraft(storage, "2", session).results, {});

  const added = { ...session, sessionExercises: [{ id: "20", plannedSets: 4 }] };
  writeSessionDraft(storage, "1", added, draft);
  assert.deepEqual(readSessionDraft(storage, "1", added), draft);
  const removed = { ...session, sessionExercises: [{ id: "20", plannedSets: 3 }] };
  const changed = { ...draft, results: changeDraftExercise(draft.results, "20", "removeSet", 2) };
  writeSessionDraft(storage, "1", removed, changed);
  assert.deepEqual(readSessionDraft(storage, "1", removed).results, { 20: { 1: row, 2: row } });
  assert.deepEqual(changeDraftExercise(changed.results, "20", "replace"), {});
  clearSessionDraft(storage, "1", session.id);
  assert.deepEqual(readSessionDraft(storage, "1", session).results, {});
});
