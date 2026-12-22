import { test } from 'vitest';
import assert from 'node:assert/strict';
import { cleanName, greeting } from '../src/lib/student-name.ts';

test('the greeting uses the name, and without one nothing made up from the e-mail', () => {
  assert.equal(greeting('Ania'), 'Cześć, Ania!');
  assert.equal(greeting(''), 'Cześć!');
});

test('a name is trimmed, and anything that is not a text is no name', () => {
  assert.equal(cleanName('  Jan   Maria '), 'Jan Maria');
  assert.equal(cleanName(undefined), '');
  assert.equal(cleanName('x'.repeat(100)).length, 40);
});
