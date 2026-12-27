import { test } from 'vitest';
import assert from 'node:assert/strict';
import { lessonQuestionExample, siteName } from '../src/lib/no-code.ts';

test('the example question for Bajtek is about code only on a programming course', () => {
  assert.match(lessonQuestionExample('python'), /elif/);
  assert.match(lessonQuestionExample(undefined), /elif/);
  assert.doesNotMatch(lessonQuestionExample('none'), /elif|kod/);
});

test('a course without programming goes under its own name, not "Kurs programowania"', () => {
  const plain = { title: 'AI w biznesie', language: 'none' };
  const python = { title: 'Python od podstaw', language: 'python' };
  assert.equal(siteName([plain]), 'AI w biznesie');
  assert.equal(siteName([python]), 'Kurs programowania');
  assert.equal(siteName([plain, python]), 'Kurs programowania');
  assert.equal(siteName([plain, { ...plain, title: 'Excel' }]), 'Kursy');
  assert.equal(siteName([]), 'Kurs programowania');
});
