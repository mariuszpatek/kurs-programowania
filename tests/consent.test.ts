import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parseConsent } from '../src/lib/consent-data.mjs';
import { preparedAnswersAsText } from '../supabase/functions/_shared/lesson-text';
import { consentProblems } from '../scripts/course-checks.mjs';

const EXAMPLE = `Marta pisze: „Uporządkuj folder z ofertami”.
=
Przenieść 14 plików z folderu Oferty do folderu Oferty 2025
+ raz = Pliki zmieniają miejsce. Da się to cofnąć.
- zawsze = Następne przeniesienia przejdą bez pytania.
- odmów = Folder zostaje, jak był.
=
Usunąć 3 pliki
- raz = Znikają trzy pliki.
- zawsze = Znikają trzy pliki i każdy następny.
+ odmów = Pliki zostają = nic się nie traci.`;

test('a situation and windows, each with what every answer leads to', () => {
  const { situation, windows } = parseConsent(EXAMPLE);
  assert.equal(situation, 'Marta pisze: „Uporządkuj folder z ofertami”.');
  assert.equal(windows.length, 2);
  assert.equal(windows[0].request, 'Przenieść 14 plików z folderu Oferty do folderu Oferty 2025');
  assert.deepEqual(windows[0].answers.raz, { good: true, note: 'Pliki zmieniają miejsce. Da się to cofnąć.' });
  assert.deepEqual(windows[1].answers['odmów'], { good: true, note: 'Pliki zostają = nic się nie traci.' });
});

test('mistakes are named', () => {
  const fails = (window: string, message: RegExp) => assert.throws(() => parseConsent(`Sytuacja\n=\n${window}`), message);
  const all = '+ raz = a\n- zawsze = b\n- odmów = c';
  assert.throws(() => parseConsent('Sama sytuacja'), /co najmniej jedno okienko/);
  fails(all, /czego dotyczy/);
  fails('Usunąć plik\n+ raz = a\n- zawsze = b', /„odmów”/);
  fails(`Usunąć plik\n${all}\n- raz = d`, /„raz”.*dwa razy/);
  fails('Usunąć plik\n- raz = a\n- zawsze = b\n- odmów = c', /co najmniej jedna/);
  fails('Usunąć plik\n+ może = a', /„\+ może = a”/);
});

test('sync-content reports a broken example', () => {
  assert.deepEqual(consentProblems('```zgoda\n' + EXAMPLE + '\n```'), []);
  assert.match(consentProblems('```zgoda\nx\n```')[0], /okienko zgody/);
});

test('the copied lesson and Bajtek get the windows without what each answer leads to', () => {
  const text = preparedAnswersAsText('Przed\n\n```zgoda\n' + EXAMPLE + '\n```\n\nPo');
  assert.match(text, /Uporządkuj folder/);
  assert.match(text, /Usunąć 3 pliki/);
  assert.doesNotMatch(text, /Da się to cofnąć|bez pytania|nic się nie traci/);
  assert.match(text, /```\n\nPo$/);
});
