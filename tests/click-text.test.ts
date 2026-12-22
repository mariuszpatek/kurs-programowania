import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parseClickText } from '../src/lib/click-text-data.mjs';
import { preparedAnswersAsText } from '../supabase/functions/_shared/lesson-text';
import { clickTextProblems } from '../scripts/course-checks.mjs';

const EXAMPLE = `Kliknij to, po czym da się rozpoznać klientkę.
=
Dzień dobry, w szafie opadły drzwi.
Pozdrawiam, Ewa Maj
=
+ Ewa Maj = Imię i nazwisko.
- szafie = Szafę ma wiele osób. Sama nic nie mówi.`;

test('the text is cut into plain pieces and fragments to click, in the order of the text', () => {
  const data = parseClickText(EXAMPLE);
  assert.equal(data.question, 'Kliknij to, po czym da się rozpoznać klientkę.');
  assert.deepEqual(data.pieces, [
    { text: 'Dzień dobry, w ' },
    { text: 'szafie', hit: false, note: 'Szafę ma wiele osób. Sama nic nie mówi.' },
    { text: ' opadły drzwi.\nPozdrawiam, ' },
    { text: 'Ewa Maj', hit: true, note: 'Imię i nazwisko.' },
  ]);
});

test('mistakes are named', () => {
  const fails = (answers: string, message: RegExp, text = 'Ala ma kota i psa Ala') => assert.throws(() => parseClickText(`Pytanie\n=\n${text}\n=\n${answers}`), message);
  fails('+ rower = x', /„rower”.*nie ma/);
  fails('+ Ala = x', /„Ala”.*więcej niż raz/);
  fails('+ ma kota = x\n- kota i = y', /„kota i”.*nachodzi/);
  fails('- kota = x', /co najmniej jeden/);
  fails('+ kota', /„\+ kota”/);
  assert.throws(() => parseClickText('Pytanie\n=\nTekst'), /trzy części/);
});

test('sync-content reports a broken example', () => {
  assert.deepEqual(clickTextProblems('```kliknij\n' + EXAMPLE + '\n```'), []);
  assert.match(clickTextProblems('```kliknij\nx\n```')[0], /kliknij w tekście/);
});

test('the copied lesson and Bajtek get the text without the answers', () => {
  const text = preparedAnswersAsText('Przed\n\n```kliknij\n' + EXAMPLE + '\n```\n\nPo');
  assert.match(text, /Ewa Maj/);
  assert.doesNotMatch(text, /Imię i nazwisko|Sama nic nie mówi/);
  assert.match(text, /```\n\nPo$/);
});
