// Closed questions in lessons: a Markdown list where every item is a checkbox, [x] on the right answer.
// The first line of an item is the answer, the indented lines under it explain it:
//
//   - [ ] 3
//     Tyle wyjdzie, gdy pętla obróci się tylko raz, jak `if`.
//   - [x] 27
//     `x` ma po kolei 1, 3, 9…
//
// The page shows A) B) C) … buttons. A wrong pick turns red with its explanation and the reader tries again;
// the right one turns green and closes the question. sync-content checks every quiz (scripts/sync-content.mjs).
// In lessons the picks are remembered (src/lib/quiz-answers.ts): quizKey() names a question, restoreQuiz() shows
// its picks again after a reload.
// Each pick also sends a "quiz-answer" event (QuizAnswer), which a "choice" task page saves as an attempt.

export type QuizOption = { correct: boolean; answer: string; explanation: string };
/** Detail of the bubbling "quiz-answer" event: which question (in page order) and what was picked. */
export type QuizAnswer = { question: number; letter: string; answer: string; correct: boolean };
/** A remembered pick: which answer (0 = A) and what it said. */
export type QuizPick = { index: number; answer: string; correct: boolean };

const LETTERS = 'ABCDEFGHIJ';

/** The quiz as HTML; answer and explanation are already rendered Markdown. */
export function quizHtml(options: QuizOption[]): string {
  const buttons = options
    .map((o, i) => `<button type="button" class="quiz-option"${o.correct ? ' data-correct' : ''}><span class="quiz-letter">${LETTERS[i]}</span><span>${o.answer}</span></button>`)
    .join('');
  const explanations = options
    .map((o) => `<div class="quiz-explanation" hidden><p class="quiz-verdict">${o.correct ? 'Dobrze!' : 'Nie tym razem.'}</p>${o.explanation}</div>`)
    .join('');
  return `<div class="quiz"><div class="quiz-options">${buttons}</div><div class="quiz-feedback" aria-live="polite">${explanations}</div></div>\n`;
}

/** Names a question by its text and answers: an edited question gets a new key, so old picks do not land on it. */
export function quizKey(question: string, answers: string[]): string {
  let hash = 0xcbf29ce484222325n; // FNV-1a, 64 bits
  for (const char of JSON.stringify([question, answers])) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * 0x100000001b3n);
  return hash.toString(16);
}

/** How a question went, for the teacher dashboard. */
export function quizResult(picks: QuizPick[]): string {
  const wrong = picks.filter((p) => !p.correct).map((p) => p.answer).join(', ');
  if (!picks.some((p) => p.correct)) return `bez dobrej odpowiedzi, wybrane: ${wrong}`;
  return wrong ? `dobrze za ${picks.length}. razem, wcześniej: ${wrong}` : 'dobrze za pierwszym razem';
}

/** The answers of a question as plain text, in order. */
export const answersOf = (quiz: HTMLElement) => [...quiz.querySelectorAll<HTMLElement>('.quiz-option')].map((b) => b.lastElementChild!.textContent ?? '');

/** What stands right above the answers: a sentence, or the code the question is about. */
function questionOf(quiz: HTMLElement): string {
  const above = quiz.previousElementSibling;
  return ((above?.querySelector('pre') ?? above)?.textContent ?? '').trim().slice(0, 300);
}

/** Marks an answer as picked and shows its explanation; the right one closes the question. */
function showPick(quiz: HTMLElement, index: number): boolean {
  const buttons = [...quiz.querySelectorAll<HTMLButtonElement>('.quiz-option')];
  const explanations = [...quiz.querySelectorAll<HTMLElement>('.quiz-explanation')];
  const correct = buttons[index].hasAttribute('data-correct');
  explanations.forEach((e, j) => (e.hidden = j !== index));
  explanations[index].classList.add(correct ? 'right' : 'wrong');
  buttons[index].classList.add(correct ? 'right' : 'wrong');
  buttons[index].disabled = true;
  if (correct) for (const other of buttons) other.disabled = true;
  return correct;
}

/** Shows remembered picks as if they had just been clicked, without sending "quiz-answer" again. */
export function restoreQuiz(quiz: HTMLElement, picks: QuizPick[]) {
  const count = quiz.querySelectorAll('.quiz-option').length;
  for (const pick of picks) if (pick.index >= 0 && pick.index < count) showPick(quiz, pick.index);
}

export function mountQuizzes(root: HTMLElement) {
  for (const [question, quiz] of root.querySelectorAll<HTMLElement>('.quiz').entries()) {
    if ('ready' in quiz.dataset) continue;
    quiz.dataset.ready = '';
    // taken now, before the code above gets its buttons ("Kopiuj", "Zapytaj")
    quiz.dataset.question = questionOf(quiz);
    quiz.dataset.key = quizKey(quiz.dataset.question, answersOf(quiz));
    const buttons = [...quiz.querySelectorAll<HTMLButtonElement>('.quiz-option')];
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => {
        const correct = showPick(quiz, i);
        const detail: QuizAnswer = { question, letter: LETTERS[i], answer: button.lastElementChild!.textContent ?? '', correct };
        quiz.dispatchEvent(new CustomEvent('quiz-answer', { detail, bubbles: true }));
      });
    });
  }
}
