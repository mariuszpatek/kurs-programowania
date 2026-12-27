import { test } from 'vitest';
import assert from 'node:assert/strict';
import { picksBefore, type AskedQuestion, type SavedAttempt } from '../src/lib/choice-progress.ts';

const questions: AskedQuestion[] = [
  { key: 'k1', answers: ['tak', 'nie'], right: 1 },
  { key: 'k2', answers: ['3', '9', '27'], right: 2 },
];
const attempt = (question: number, letter: string, answer: string, key?: string): SavedAttempt => ({ results: { question, letter, answer, key } });

test('answers given before a reload count: right ones from two visits solve the task', () => {
  const picks = picksBefore(questions, [attempt(1, 'B', 'nie'), attempt(2, 'A', '3'), attempt(2, 'C', '27')]);
  assert.deepEqual(picks, [
    [{ index: 1, answer: 'nie', correct: true }],
    [{ index: 0, answer: '3', correct: false }, { index: 2, answer: '27', correct: true }],
  ]);
});

test('a question answered right stays closed, whatever was clicked in it on a later visit', () => {
  const [, second] = picksBefore(questions, [attempt(2, 'C', '27'), attempt(2, 'A', '3'), attempt(2, 'C', '27')]);
  assert.deepEqual(second.map((p) => p.index), [2]);
});

test('the same wrong answer picked on two visits is shown once', () => {
  const [, second] = picksBefore(questions, [attempt(2, 'A', '3'), attempt(2, 'A', '3')]);
  assert.equal(second.length, 1);
});

test('a question edited since then starts from zero', () => {
  // other words under the same letter, a letter and a question that are gone, another key
  const old = [attempt(1, 'B', 'może'), attempt(2, 'D', '81'), attempt(3, 'A', 'tak'), attempt(2, 'C', '27', 'stary')];
  assert.deepEqual(picksBefore(questions, old), [[], []]);
  assert.equal(picksBefore(questions, [attempt(2, 'C', '27', 'k2')])[1].length, 1);
});

test('whether an answer is right comes from the page, and attempts without a pick are skipped', () => {
  const nowNine = [questions[0], { ...questions[1], right: 1 }];
  assert.equal(picksBefore(nowNine, [attempt(2, 'C', '27')])[1][0].correct, false);
  assert.deepEqual(picksBefore(questions, [{ results: null }, { results: [] }, { results: { question: 1 } }]), [[], []]);
});
