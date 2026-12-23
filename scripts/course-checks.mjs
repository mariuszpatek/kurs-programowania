// Checks of course content that need no Python, used by sync-content.mjs. They return the problems as sentences.
import { Marked } from 'marked';
import { parseClickText } from '../src/lib/click-text-data.mjs';
import { parseConsent } from '../src/lib/consent-data.mjs';
import { parseNextWord } from '../src/lib/next-word-tree.mjs';
import { parseBlocks } from '../src/lib/prompt-blocks-data.mjs';
import { parsePromptKey } from '../supabase/functions/_shared/prompt-key.mjs';

const isQuiz = (token) => token?.type === 'list' && token.items.every((item) => item.task);

/** A "choice" task is questions, each with a quiz right under it. On a programming course a question is a
 * ```python block; `checks` (the code and the [x] answer) go to the validator, which runs the code and compares;
 * several printed lines are written "10, 20, 30". On a course without programming a question is text. */
export function choiceChecks(body_md, coding) {
  const problems = [];
  const checks = [];
  const blocks = new Marked().lexer(body_md).filter((t) => t.type !== 'space');
  blocks.forEach((token, i) => {
    if (!isQuiz(token)) return;
    const question = blocks[i - 1];
    if (!coding) {
      if (!question || isQuiz(question) || ['heading', 'hr'].includes(question.type)) problems.push(`nad odpowiedziami „${token.items[0].text.split('\n')[0]}…” nie ma pytania`);
      return;
    }
    if (question?.type !== 'code' || !/^(python|py)\b/.test(question.lang ?? '')) return void problems.push('pytanie musi stać zaraz pod blokiem ```python z kodem');
    const right = token.items.find((item) => item.checked);
    if (right) checks.push({ code: question.text, answer: right.text.split('\n')[0].replaceAll('`', '').trim() });
  });
  if (!blocks.some(isQuiz)) problems.push('zadanie z wyborem (kind: choice) nie ma żadnego pytania z listą [ ] / [x]');
  return { problems, checks };
}

/** A course with `language: none` has nothing to run: no code tasks, tests or runnable examples. */
export function noCodeProblems(tasks, lessons) {
  const hasPython = (md) => /^\s*```(python|py)\b/m.test(md);
  return [
    ...tasks.filter((t) => ['code', 'predict'].includes(t.kind) || t.tests).map((t) => `zadanie ${t.slug}: kurs bez programowania nie ma zadań z kodem (kind: choice, prompt, local albo explain)`),
    ...tasks.filter((t) => hasPython(t.body_md)).map((t) => `zadanie ${t.slug}: blok \`\`\`python w kursie bez programowania`),
    ...lessons.filter((l) => hasPython(l.body_md)).map((l) => `lekcja ${l.number}: blok \`\`\`python w kursie bez programowania`),
  ];
}

/** Runs `parse` on every example with this fence; what it throws is a problem. */
function exampleProblems(body_md, fence, name, parse) {
  const problems = [];
  const lexer = new Marked();
  lexer.walkTokens(lexer.lexer(body_md), (token) => {
    if (token.type !== 'code' || token.lang !== fence) return;
    try {
      parse(token.text);
    } catch (err) {
      problems.push(`przykład „${name}”: ${err.message}`);
    }
  });
  return problems;
}

/** Every ```słowo example must be a tree the page can show (src/lib/next-word-tree.mjs). */
export const nextWordProblems = (body_md) => exampleProblems(body_md, 'słowo', 'następne słowo', parseNextWord);

/** Every ```klocki example needs an answer for each combination (src/lib/prompt-blocks-data.mjs). */
export const promptBlockProblems = (body_md) => exampleProblems(body_md, 'klocki', 'polecenie z klocków', parseBlocks);

/** Every fragment of a ```kliknij example must be in its text once (src/lib/click-text-data.mjs). */
export const clickTextProblems = (body_md) => exampleProblems(body_md, 'kliknij', 'kliknij w tekście', parseClickText);

/** Every window of a ```zgoda example needs all three answers (src/lib/consent-data.mjs). */
export const consentProblems = (body_md) => exampleProblems(body_md, 'zgoda', 'okienko zgody', parseConsent);

/** A "prompt" task is graded by the criteria in its .teacher.md (supabase/functions/_shared/prompt-key.mjs). */
export function promptTaskProblems(tasks) {
  return tasks.filter((t) => t.kind === 'prompt').flatMap((t) => {
    try {
      parsePromptKey(t.teacher_notes);
      return [];
    } catch (err) {
      return [`zadanie ${t.slug} (kind: prompt, plik .teacher.md): ${err.message}`];
    }
  });
}
