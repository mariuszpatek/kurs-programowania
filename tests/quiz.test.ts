import { test } from 'vitest';
import assert from 'node:assert/strict';
import { quizKey, quizResult } from '../src/lib/quiz.ts';

test('the key of a question changes with its text or its answers, so old picks never land on a new question', () => {
  const key = quizKey('Ile razy?', ['3', '27']);
  assert.equal(quizKey('Ile razy?', ['3', '27']), key);
  assert.notEqual(quizKey('Ile razy teraz?', ['3', '27']), key);
  assert.notEqual(quizKey('Ile razy?', ['27', '3']), key);
  assert.notEqual(quizKey('Ile razy?', ['32', '7']), key);
});

test('the result for the dashboard: right at once, right after mistakes, not solved', () => {
  const pick = (answer: string, correct: boolean) => ({ index: 0, answer, correct });
  assert.equal(quizResult([pick('27', true)]), 'dobrze za pierwszym razem');
  assert.equal(quizResult([pick('9', false), pick('27', true)]), 'dobrze za 2. razem, wcześniej: 9');
  assert.equal(quizResult([pick('9', false), pick('3', false)]), 'bez dobrej odpowiedzi, wybrane: 9, 3');
});
