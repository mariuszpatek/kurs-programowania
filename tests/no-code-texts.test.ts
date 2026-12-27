import { test } from 'vitest';
import assert from 'node:assert/strict';
import { lessonQuestionExample } from '../src/lib/no-code.ts';

test('the example question for Bajtek is about code only on a programming course', () => {
  assert.match(lessonQuestionExample('python'), /elif/);
  assert.match(lessonQuestionExample(undefined), /elif/);
  assert.doesNotMatch(lessonQuestionExample('none'), /elif|kod/);
});
