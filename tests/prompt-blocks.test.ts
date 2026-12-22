import { test } from 'vitest';
import assert from 'node:assert/strict';
import { answerFor, parseBlocks, promptOf } from '../src/lib/prompt-blocks-data.mjs';
import { promptBlocksHtml } from '../src/lib/prompt-blocks.ts';
import { promptBlockProblems } from '../scripts/course-checks.mjs';
import { preparedAnswersAsText } from '../supabase/functions/_shared/lesson-text.ts';

const EXAMPLE = `Claude Haiku 5.5, 22.12.2026
# Sytuacja
Jesteśmy warsztatem.
# Zadanie (zawsze)
Napisz mail.
# Materiał
Cena 4800 zł.

Termin 6 tygodni.
=
Szablon z [nawiasami].
= Sytuacja
! Wie, kto pisze.
Pani Anno, [kwota].
= Materiał
Dzień dobry, 4800 zł.
= Sytuacja + Materiał
! Jest wszystko.
Pani Anno,

- 4800 zł`;

test('blocks in order, one of them always on, an answer for every combination', () => {
  const data = parseBlocks(EXAMPLE);
  assert.equal(data.source, 'Claude Haiku 5.5, 22.12.2026');
  assert.deepEqual(data.blocks.map((b) => [b.name, b.fixed]), [['Sytuacja', false], ['Zadanie', true], ['Materiał', false]]);
  assert.equal(data.blocks[2].text, 'Cena 4800 zł.\n\nTermin 6 tygodni.');
  assert.equal(data.answers.length, 4);
  assert.deepEqual(answerFor(data, new Set(['Materiał', 'Sytuacja'])), { on: ['Sytuacja', 'Materiał'], comment: 'Jest wszystko.', text: 'Pani Anno,\n\n- 4800 zł' });
  assert.equal(answerFor(data, new Set()).text, 'Szablon z [nawiasami].');
});

test('the prompt is the blocks that are on, in their order', () => {
  const data = parseBlocks(EXAMPLE);
  assert.equal(promptOf(data, new Set()), 'Napisz mail.');
  assert.equal(promptOf(data, new Set(['Materiał', 'Sytuacja'])), 'Jesteśmy warsztatem.\n\nNapisz mail.\n\nCena 4800 zł.\n\nTermin 6 tygodni.');
});

test('mistakes are named', () => {
  const fails = (text: string, message: RegExp) => assert.throws(() => parseBlocks(text), message);
  fails(EXAMPLE.replace('= Materiał\n', '= Materjał\n'), /„Materjał”/);
  fails(EXAMPLE.replace('= Materiał\nDzień dobry, 4800 zł.\n', ''), /brakuje odpowiedzi dla: Materiał$/);
  fails(EXAMPLE.replace('= Materiał\n', '= Sytuacja\n'), /dwa razy/);
  fails(EXAMPLE.replace(' (zawsze)', ''), /\(zawsze\)/);
  fails(EXAMPLE.replace('Claude Haiku 5.5, 22.12.2026\n', ''), /pierwsza linijka/);
});

test('our comment stands above the "Odpowiedź modelu" caption, so it does not read as the words of the model', () => {
  const html = promptBlocksHtml(EXAMPLE, (md) => md);
  const answer = html.slice(html.indexOf('data-on="Sytuacja"'));
  const [comment, caption, text] = ['Wie, kto pisze.', 'Odpowiedź modelu', '[kwota]'].map((s) => answer.indexOf(s));
  assert.ok(comment > 0 && comment < caption && caption < text);
});

test('sync-content reports a broken example', () => {
  assert.deepEqual(promptBlockProblems('```klocki\n' + EXAMPLE + '\n```'), []);
  assert.equal(promptBlockProblems('```klocki\nx\n```').length, 1);
});

test('the export and Bajtek get the prompt parts without the prepared answers', () => {
  const text = preparedAnswersAsText('Przed\n\n```klocki\n' + EXAMPLE + '\n```\n\nPo');
  assert.match(text, /# Materiał\nCena 4800 zł\.\n\nTermin 6 tygodni\.\n```\n\nPo/);
  assert.doesNotMatch(text, /Szablon|Dzień dobry|Jest wszystko/);
  assert.equal(preparedAnswersAsText('```\n= nic\n```'), '```\n= nic\n```');
});
