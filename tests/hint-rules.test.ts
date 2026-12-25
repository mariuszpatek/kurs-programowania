import { test } from 'vitest';
import assert from 'node:assert/strict';
import { availableHints, lockedHintText } from '../src/lib/hint-rules';

const nothingYet = { total: 3, kind: 'code', failed: 0, passed: false, isTeacher: false };

test('a checked task: the first hint after two failed checks, then one more after each', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map((failed) => availableHints({ ...nothingYet, failed })), [0, 0, 1, 2, 3, 3]);
});

test('a teacher and a student who passed can open all of them', () => {
  assert.equal(availableHints({ ...nothingYet, isTeacher: true }), 3);
  assert.equal(availableHints({ ...nothingYet, passed: true }), 3);
});

test('a task handed in without a check never fails, so its hints are open from the start', () => {
  assert.equal(availableHints({ ...nothingYet, kind: 'local' }), 3);
});

test('the text under a locked hint says how many failed checks are left', () => {
  assert.equal(lockedHintText(0, 0), 'Podpowiedź odblokuje się po 2 nieudanych sprawdzeniach. Najpierw spróbuj samodzielnie.');
  assert.equal(lockedHintText(0, 1), 'Podpowiedź odblokuje się po 2 nieudanych sprawdzeniach (zostało 1). Najpierw spróbuj samodzielnie.');
  assert.equal(lockedHintText(1, 2), 'Kolejna podpowiedź odblokuje się po następnym nieudanym sprawdzeniu.');
});
