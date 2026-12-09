import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestNextSet } from "../../client/src/features/training/next-set.js";

const comparableSets = {
  target: { reps: 10, weight: 20 }, last: { reps: 10, weight: 20 },
  lastPlan: { reps: 10, weight: 20 }, previous: { reps: 10, weight: 20 },
  rest: 90, restTarget: 60, maxReps: 20
};

test("T28 increases repetitions when performance and recovery allow it", () => {
  assert.equal(suggestNextSet({ ...comparableSets, feeling: 5 })?.reps, 11);
});

test("T29 decreases repetitions when the user reports difficulty", () => {
  assert.equal(suggestNextSet({ ...comparableSets, feeling: 2 })?.reps, 9);
});

test("T30 does not suggest an increase at a different weight or with insufficient rest", () => {
  assert.equal(suggestNextSet({ ...comparableSets, feeling: 5, previous: { reps: 10, weight: 15 } }), null);
  assert.equal(suggestNextSet({ ...comparableSets, feeling: 5, rest: 30 }), null);
});
