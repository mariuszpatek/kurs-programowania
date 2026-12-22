import { test } from 'vitest';
import assert from 'node:assert/strict';
import { choiceChecks, nextWordProblems, noCodeProblems } from '../scripts/course-checks.mjs';

const answers = '- [ ] tak\n  Nie, bo…\n- [x] nie\n  Dobrze.';
const code = '```python\nprint(3)\n```';

test('programming course: a question is code with the answers right under it', () => {
  const { problems, checks } = choiceChecks(`${code}\n\n- [ ] 2\n  Nie.\n- [x] \`3\`\n  Tak.`, true);
  assert.deepEqual(problems, []);
  assert.deepEqual(checks, [{ code: 'print(3)', answer: '3' }]);
  assert.equal(choiceChecks(`Czy to prawda?\n\n${answers}`, true).problems.length, 1);
});

test('course without programming: a question is text with the answers right under it', () => {
  assert.deepEqual(choiceChecks(`## 1\n\nCzy to prawda?\n\n${answers}\n\n> Mail klienta\n\n${answers}`, false), { problems: [], checks: [] });
});

test('answers without a question above them are a mistake', () => {
  for (const body of [answers, `## Pytanie 1\n\n${answers}`, `Czy?\n\n${answers}\n\n---\n\n${answers}`]) {
    assert.equal(choiceChecks(body, false).problems.length, 1, body);
  }
});

test('a choice task without any question is a mistake', () => {
  assert.equal(choiceChecks('Sam tekst.', false).problems.length, 1);
  assert.equal(choiceChecks('Sam tekst.', true).problems.length, 1);
});

test('a course without programming has no code tasks, tests or runnable examples', () => {
  const lesson = { number: 1, body_md: 'Tekst.' };
  assert.deepEqual(noCodeProblems([{ slug: '01-a', kind: 'choice', body_md: '', tests: '' }], [lesson]), []);
  assert.equal(noCodeProblems([{ slug: '01-a', kind: 'code', body_md: '', tests: '' }], [lesson]).length, 1);
  assert.equal(noCodeProblems([{ slug: '01-a', kind: 'predict', body_md: '', tests: '' }], [lesson]).length, 1);
  assert.equal(noCodeProblems([], [{ number: 2, body_md: code }]).length, 1);
});

test('a broken "następne słowo" example is reported', () => {
  assert.deepEqual(nextWordProblems('```słowo\nStart\n50% raz\n40% dwa\n```'), []);
  assert.equal(nextWordProblems('```słowo\nStart\n50% raz\n60% dwa\n```').length, 1);
});
