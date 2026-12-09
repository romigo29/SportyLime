function comparableWeight(reference, result) {
  const weight = (value) => value == null || value === "" ? 0 : Number(value);
  return weight(reference.weight) === weight(result.weight);
}

function reps(value, max) {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= max ? count : null;
}

export function suggestNextSet({ target, last, lastPlan, previous, feeling, rest, restTarget, maxReps }) {
  const targetReps = reps(target.reps, maxReps);
  if (!targetReps) return null;

  const lastReps = last && reps(last.reps, maxReps);
  const plannedReps = lastPlan && reps(lastPlan.reps, maxReps);
  const previousReps = previous && reps(previous.reps, maxReps);
  const belowPlan = lastReps && plannedReps && lastReps < plannedReps && comparableWeight(lastPlan, last);
  const belowPrevious = lastReps && previousReps && lastReps < previousReps && comparableWeight(previous, last);
  if (Number(feeling) <= 2 || belowPlan || belowPrevious) {
    if (targetReps <= 1) return null;
    const reason = Number(feeling) <= 2 ? "Вы отметили, что сейчас тяжело." :
      belowPlan ? "В прошлом подходе этой тренировки повторений было меньше плана при том же весе." :
        "При том же весе повторений было меньше, чем в прошлой тренировке.";
    return { reps: targetReps - 1, reason };
  }

  if (Number(feeling) >= 4 && rest != null && rest >= restTarget && targetReps < maxReps &&
      lastReps >= targetReps && previousReps >= targetReps && plannedReps &&
      lastReps >= plannedReps && lastReps >= previousReps &&
      comparableWeight(target, last) && comparableWeight(lastPlan, last) && comparableWeight(previous, last)) {
    return { reps: targetReps + 1, reason: "Вы чувствуете себя хорошо, выполнили план и повторили или улучшили прошлый результат. Пауза выдержана." };
  }
  return null;
}
