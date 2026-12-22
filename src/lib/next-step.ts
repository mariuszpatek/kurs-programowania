// Where to go next: after a passed task (task page) and when the student comes back ("Kontynuuj" on the
// home page). Pure functions; lessons and tasks come in the order of the course.
import type { TaskStatus } from './progress';

type LessonRef = { number: number };
type TaskRef = { id: string; lesson_number: number };
export type Step<L, T> = { lesson: L } | { task: T };
/** The last thing the student opened (lms_visits); both are null for the course page itself. */
export type Place = { lesson_number: number | null; task_id: string | null };

function lessonAfter<L extends LessonRef>(number: number, lessons: L[]): { lesson: L } | null {
  const lesson = lessons.find((l) => l.number > number);
  return lesson ? { lesson } : null;
}

/** The next task of the lesson, after the last one the next lesson, null when that is not unlocked yet. */
export function afterTask<L extends LessonRef, T extends TaskRef>(task: T, lessons: L[], tasks: T[]): Step<L, T> | null {
  const next = tasks[tasks.findIndex((t) => t.id === task.id) + 1];
  return next?.lesson_number === task.lesson_number ? { task: next } : lessonAfter(task.lesson_number, lessons);
}

/** What to open on coming back; null when everything unlocked so far is done. */
export function resumeAt<L extends LessonRef, T extends TaskRef>(
  lessons: L[],
  tasks: T[],
  statuses: Map<string, TaskStatus>,
  last: Place | null,
): Step<L, T> | null {
  const undone = tasks.filter((t) => statuses.get(t.id) !== 'done');
  const firstUndone = () => (undone[0] ? { task: undone[0] } : null);

  /** The rest of a lesson: undone tasks after `after` first, then the skipped ones, then the next lesson. */
  const from = (number: number, after?: T) => {
    const left = undone.filter((t) => t.lesson_number === number);
    const task = (after && left.find((t) => tasks.indexOf(t) > tasks.indexOf(after))) ?? left[0];
    return task ? { task } : (lessonAfter(number, lessons) ?? firstUndone());
  };

  const lastTask = tasks.find((t) => t.id === last?.task_id);
  if (lastTask) return undone.includes(lastTask) ? { task: lastTask } : from(lastTask.lesson_number, lastTask);

  const lastLesson = lessons.find((l) => l.number === last?.lesson_number);
  if (lastLesson) {
    const its = tasks.filter((t) => t.lesson_number === lastLesson.number);
    const finished = its.length > 0 && !its.some((t) => undone.includes(t));
    return finished ? from(lastLesson.number) : { lesson: lastLesson };
  }

  // no visits to go by: the furthest lesson with any work in it
  const furthest = tasks.findLast((t) => statuses.get(t.id) !== 'todo');
  if (furthest) return from(furthest.lesson_number);
  return lessons[0] ? { lesson: lessons[0] } : null;
}
