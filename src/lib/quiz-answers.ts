// Remembers the answers to the questions inside a lesson (src/lib/quiz.ts) in lms_quiz_answers, one row per
// question: the student sees them again after a reload or on another device, the teacher sees them in the dashboard.
// ("Choice" tasks are not covered: there every pick is an attempt.)
import { supabase, currentUser } from './supabase';
import { restoreQuiz, type QuizAnswer, type QuizPick } from './quiz';
import { saveOrSay } from './save-notice';
import type { Access } from './content';

export function rememberQuizzes(access: Access, courseId: string, lessonNumber: number, body: HTMLElement) {
  // the teacher's own clicking (also in the student preview) is not a student's answer
  if (access.canPreview || !body.querySelector('.quiz')) return;
  const picks = new Map<string, QuizPick[]>();

  async function load() {
    const user = await currentUser();
    const { data, error } = await supabase
      .from('lms_quiz_answers')
      .select('quiz_key, picks')
      .eq('user_id', user!.id)
      .eq('course_id', courseId)
      .eq('lesson_number', lessonNumber);
    if (error) return console.warn('Quiz answers not loaded', error);
    for (const row of data as { quiz_key: string; picks: QuizPick[] }[]) {
      picks.set(row.quiz_key, row.picks);
      const quiz = body.querySelector<HTMLElement>(`.quiz[data-key="${CSS.escape(row.quiz_key)}"]`);
      if (quiz) restoreQuiz(quiz, row.picks);
    }
  }

  async function add(quiz: HTMLElement, pick: QuizPick) {
    const key = quiz.dataset.key!;
    const known = picks.get(key) ?? [];
    if (known.some((p) => p.index === pick.index)) return;
    picks.set(key, [...known, pick]);
    await saveOrSay(quiz, () => save(quiz, key));
  }

  /** Sends all the picks of a question, so sending it again also brings the ones that did not get through. */
  async function save(quiz: HTMLElement, key: string): Promise<boolean> {
    const { error } = await supabase.from('lms_quiz_answers').upsert(
      { course_id: courseId, lesson_number: lessonNumber, quiz_key: key, question: quiz.dataset.question ?? '', picks: picks.get(key) },
      { onConflict: 'user_id,course_id,lesson_number,quiz_key' },
    );
    if (error) console.warn('Quiz answer not saved', error);
    return !error;
  }

  // one at a time, after the saved ones are known: a quick second click must not overtake the first
  let queue = load();
  body.addEventListener('quiz-answer', (e) => {
    const { letter, answer, correct } = (e as CustomEvent<QuizAnswer>).detail;
    const index = letter.charCodeAt(0) - 'A'.charCodeAt(0);
    queue = queue.then(() => add(e.target as HTMLElement, { index, answer, correct }));
  });
}
