const storageKey = (userId, sessionId) => `sportylime.sessionDraft.${userId}.${sessionId}`;

export function readSessionDraft(storage, userId, session) {
  const empty = { feeling: "3", comment: "", results: {} };
  try {
    const draft = JSON.parse(storage.getItem(storageKey(userId, session.id)));
    if (!draft) return empty;
    const results = Object.fromEntries(session.sessionExercises
      .filter((item) => draft.plan?.[item.id] === item.plannedSets && draft.results?.[item.id])
      .map((item) => [item.id, draft.results[item.id]]));
    return { feeling: draft.feeling ?? "3", comment: draft.comment ?? "", results };
  } catch {
    return empty;
  }
}

export function writeSessionDraft(storage, userId, session, draft) {
  const plan = Object.fromEntries(session.sessionExercises.map((item) => [item.id, item.plannedSets]));
  storage.setItem(storageKey(userId, session.id), JSON.stringify({ ...draft, plan }));
}

export function clearSessionDraft(storage, userId, sessionId) {
  storage.removeItem(storageKey(userId, sessionId));
}

export function changeDraftExercise(results, itemId, operation, setNumber) {
  const updated = { ...results };
  if (operation === "replace" || operation === "remove") delete updated[itemId];
  if (operation === "removeSet") {
    updated[itemId] = Object.fromEntries(Object.entries(results[itemId] ?? {})
      .filter(([number]) => Number(number) !== setNumber)
      .map(([number, row]) => [Number(number) > setNumber ? Number(number) - 1 : number, row]));
  }
  return updated;
}
