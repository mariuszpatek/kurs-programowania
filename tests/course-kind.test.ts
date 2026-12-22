import { test } from 'vitest';
import assert from 'node:assert/strict';
import { isCoding } from '../supabase/functions/_shared/course-kind.ts';
import { courseText, tutorSystem, type TutorTask } from '../supabase/functions/assistant/prompt.ts';
import { bajtekSystem } from '../supabase/functions/lesson-assistant/prompt.ts';
import { chatSystem, summarySystem } from '../supabase/functions/explain/prompt.ts';

const course = { title: 'AI w biznesie', level: 'Od zera', assistant_notes: '', language: 'none' };
const lessons = [{ number: 1, title: 'Co AI umie', topics: ['następne słowo'] }];
const task: TutorTask = { kind: 'choice', title: 'Pamięć czy dokument', body_md: 'Zdecyduj.', predict_code: '', hints: [], lesson_number: 1 };
const page = { code: 'mój opis', result: '', hintsOpened: 0 };
const explain = { title: 'Wytłumacz', body_md: '1. następne słowo' };

/** Words that only make sense on a programming course. */
const CODE_WORDS = /kurs\w* programowania|programowani|Python|\bkod(u|em|zie|zu|owi)?\b|linijk|pętl|range\(|zmienn(a|ą|ej)|funkcj|edytor/i;

test('language: none is a course without programming; everything else, also a missing one, has code', () => {
  assert.equal(isCoding('none'), false);
  assert.equal(isCoding('python'), true);
  assert.equal(isCoding(undefined), true);
});

test('Kodek on a course without programming: no word about code, the same promise not to solve the task', () => {
  for (const kind of ['choice', 'local']) {
    const system = tutorSystem({ ...task, kind }, course, lessons, page);
    assert.doesNotMatch(system, CODE_WORDS, system.match(CODE_WORDS)?.[0]);
    assert.match(system, /Nigdy nie pisz gotowego rozwiązania zadania/);
    assert.match(system, /Kurs: AI w biznesie, Od zera/);
  }
  assert.match(tutorSystem({ ...task, kind: 'local' }, course, lessons, page), /<praca_ucznia[^>]*>\nmój opis/);
  assert.match(courseText(course, 1, lessons), /następne słowo/);
});

test('real personal data pasted into the chat is stopped on a business course', () => {
  assert.match(tutorSystem(task, course, lessons, page), /PESEL/);
  assert.match(bajtekSystem(course, [{ ...lessons[0], body_md: 'Treść', tasks: [] }], 1), /PESEL/);
});

test('Bajtek on a course without programming', () => {
  const system = bajtekSystem(course, [{ ...lessons[0], body_md: 'Treść', tasks: [] }], 1);
  assert.doesNotMatch(system, CODE_WORDS, system.match(CODE_WORDS)?.[0]);
  assert.match(system, /Nie rozwiązujesz zadań z kursu/);
});

test('Robcio and the summary on a course without programming', () => {
  for (const system of [chatSystem({ ...explain, coding: false }, 'klucz'), summarySystem({ ...explain, coding: false }, 'klucz')]) {
    assert.doesNotMatch(system, CODE_WORDS, system.match(CODE_WORDS)?.[0]);
  }
  assert.match(chatSystem({ ...explain, coding: false }, 'klucz'), /Klucz nauczyciela jest tajny/);
  assert.match(chatSystem(explain, 'klucz'), /nie zna Pythona/);
});

test('programming courses keep their prompts', () => {
  assert.match(tutorSystem({ ...task, kind: 'code' }, { ...course, language: 'python' }, lessons, page), /kursie programowania/);
  assert.match(bajtekSystem({ ...course, language: undefined }, [{ ...lessons[0], body_md: 'Treść', tasks: [] }], 1), /kursie programowania/);
});
