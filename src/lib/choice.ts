// "Choose the answer" task: the questions are quizzes in the task text (src/lib/quiz.ts).
// Every pick is saved as an attempt, so hints unlock after wrong ones and the teacher sees them;
// the attempt that leaves every question answered right is the passing one. Answers from earlier visits
// are shown again and count, so a reload in the middle of a task takes nothing away.
import { saveAttempt } from './progress';
import { saveOrSay } from './save-notice';
import { answersOf, restoreQuiz, type QuizAnswer } from './quiz';
import { picksBefore, type SavedAttempt } from './choice-progress';
import { supabase, currentUser } from './supabase';
import { taskState } from './state';

type Pick = QuizAnswer & { key: string };

/** `restore`: false for the teacher, who shows the questions to a class and needs them open every time. */
export function mountChoice(body: HTMLElement, task: { id: string }, { restore, onPassed }: { restore: boolean; onPassed: () => void }) {
  const quizzes = [...body.querySelectorAll<HTMLElement>('.quiz')];
  const total = quizzes.length;
  const solved = new Set<number>();
  const lines: string[] = [];

  function count(pick: Pick): string {
    if (pick.correct) solved.add(pick.question);
    const line = `Pytanie ${pick.question + 1}: ${pick.letter}) ${pick.answer} (${pick.correct ? 'dobrze' : 'źle'})`;
    lines.push(line);
    taskState.lastResult = `Odpowiedzi ucznia:\n${lines.join('\n')}\nDobrze rozwiązane pytania: ${solved.size} z ${total}`;
    return line;
  }

  function save(place: HTMLElement, line: string, { question, letter, answer, correct, key }: Pick) {
    const passed = solved.size === total;
    const results = { question: question + 1, letter, answer, correct, solved: solved.size, total, key };
    void saveOrSay(place, () => saveAttempt(task.id, line, passed, results));
  }

  async function load() {
    const user = await currentUser();
    if (!user) return;
    const { data, error } = await supabase
      .from('lms_attempts')
      .select('passed, results')
      .eq('user_id', user.id)
      .eq('task_id', task.id)
      .order('created_at');
    if (error) return console.warn('Earlier answers not loaded', error);
    const attempts = data as (SavedAttempt & { passed: boolean })[];
    const questions = quizzes.map((quiz) => ({
      key: quiz.dataset.key!,
      answers: answersOf(quiz),
      right: [...quiz.querySelectorAll('.quiz-option')].findIndex((b) => b.hasAttribute('data-correct')),
    }));
    let last: { pick: Pick; line: string } | undefined;
    for (const [question, picks] of picksBefore(questions, attempts).entries()) {
      restoreQuiz(quizzes[question], picks);
      for (const { index, answer, correct } of picks) {
        const pick = { question, letter: String.fromCharCode('A'.charCodeAt(0) + index), answer, correct, key: questions[question].key };
        last = { pick, line: count(pick) };
      }
    }
    if (attempts.some((a) => a.passed)) onPassed();
    // every question was answered right, but on separate visits, back when those did not add up
    else if (last && solved.size === total) save(quizzes[last.pick.question], last.line, last.pick);
  }

  // one at a time, after the earlier answers are known: a quick first click must not be counted without them
  let queue = restore ? load().catch((e) => console.warn('Earlier answers not loaded', e)) : Promise.resolve();
  body.addEventListener('quiz-answer', (e) => {
    const quiz = e.target as HTMLElement;
    const pick = { ...(e as CustomEvent<QuizAnswer>).detail, key: quiz.dataset.key! };
    queue = queue.then(() => save(quiz, count(pick), pick));
  });
}
