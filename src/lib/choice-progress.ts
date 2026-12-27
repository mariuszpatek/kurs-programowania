// Which answers of a "choice" task were already given on earlier visits, read from its saved attempts.
// Pure, so the tests run in Node; choice.ts puts the result on the page.
import type { QuizPick } from './quiz';

/** A question as it is on the page now. */
export type AskedQuestion = { key: string; answers: string[]; right: number };
/** The pick choice.ts saves with an attempt; `key` is missing in attempts from before it was saved. */
export type SavedAttempt = { results: unknown };
type SavedPick = { question: number; letter: string; answer: string; key?: string };

/** Picks per question, oldest attempt first. A question ends with its right answer; picks from an edited question are left out. */
export function picksBefore(questions: AskedQuestion[], attempts: SavedAttempt[]): QuizPick[][] {
  const picks: QuizPick[][] = questions.map(() => []);
  for (const { results } of attempts) {
    const saved = results as Partial<SavedPick> | null;
    if (typeof saved?.question !== 'number' || typeof saved.letter !== 'string') continue;
    const question = questions[saved.question - 1];
    const index = saved.letter.charCodeAt(0) - 'A'.charCodeAt(0);
    if (!question || question.answers[index] !== saved.answer || (saved.key && saved.key !== question.key)) continue;
    const known = picks[saved.question - 1];
    if (known.some((p) => p.correct || p.index === index)) continue;
    known.push({ index, answer: saved.answer, correct: index === question.right });
  }
  return picks;
}
