import { test } from 'vitest';
import assert from 'node:assert/strict';
import { append, parseNextWord, pickWeighted } from '../src/lib/next-word-tree.mjs';

const EXAMPLE = `Drewutnia działa od
41% 1998 roku
  60% i robi schody
    = Zmyślone schody.
  30% i robi stoły
33% 2005 roku
= Model nie zna tej firmy.`;

test('a tree of next words: percents, branches, an ending of its own or the common one', () => {
  const tree = parseNextWord(EXAMPLE);
  assert.equal(tree.start, 'Drewutnia działa od');
  assert.deepEqual(tree.next.map((n) => [n.percent, n.text]), [[41, '1998 roku'], [33, '2005 roku']]);
  assert.deepEqual(tree.next[0].next.map((n) => n.text), ['i robi schody', 'i robi stoły']);
  assert.equal(tree.next[0].next[0].note, 'Zmyślone schody.');
  assert.equal(tree.next[0].next[1].note, undefined);
  assert.equal(tree.note, 'Model nie zna tej firmy.');
});

test('mistakes are named with the line', () => {
  const fails = (text: string, message: RegExp) => assert.throws(() => parseNextWord(text), message);
  fails('Tylko początek', /co najmniej dwóch/);
  fails('Start\n50% raz\n60% dwa', /razem 110%/);
  fails('Start\n50 raz\n10% dwa', /„50 raz”/);
  fails('Start\n50% raz\n    10% za głęboko\n10% dwa', /wcięta/);
  fails('Start\n0% raz\n10% dwa', /od 1 do 100/);
});

test('one certain word is allowed deeper in the tree, where there is nothing to choose', () => {
  assert.equal(parseNextWord('Start\n50% raz\n  99% dalej\n10% dwa').next[0].next.length, 1);
});

test('punctuation sticks to the word before it', () => {
  assert.equal(append('Stolicą jest', 'Warszawa'), 'Stolicą jest Warszawa');
  assert.equal(append('Warszawa', ', a nie Kraków'), 'Warszawa, a nie Kraków');
});

test('drawing follows the percents; words outside the list do not count', () => {
  const [a, b] = [{ percent: 60, text: 'a', next: [] }, { percent: 20, text: 'b', next: [] }];
  assert.equal(pickWeighted([a, b], 0).text, 'a');
  assert.equal(pickWeighted([a, b], 0.74).text, 'a');
  assert.equal(pickWeighted([a, b], 0.76).text, 'b');
  assert.equal(pickWeighted([a, b], 0.9999).text, 'b');
});
