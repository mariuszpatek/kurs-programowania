import { test } from 'vitest';
import assert from 'node:assert/strict';
import { afterTask, resumeAt } from '../src/lib/next-step.ts';
import type { TaskStatus } from '../src/lib/progress.ts';

const lessons = [{ number: 1 }, { number: 2 }, { number: 3 }];
const task = (id: string, lesson_number: number) => ({ id, lesson_number });
const tasks = [task('1a', 1), task('1b', 1), task('2a', 2), task('2b', 2), task('2c', 2)];
const statuses = (done: string[], started: string[] = []) =>
  new Map<string, TaskStatus>(tasks.map((t) => [t.id, done.includes(t.id) ? 'done' : started.includes(t.id) ? 'started' : 'todo']));
const at = (lesson_number: number | null, task_id: string | null = null) => ({ lesson_number, task_id });
const name = (step: ReturnType<typeof resumeAt<(typeof lessons)[0], (typeof tasks)[0]>>) => step && ('task' in step ? step.task.id : `lekcja ${step.lesson.number}`);

test('after a task: the next one, then the next lesson, then nothing', () => {
  assert.equal(name(afterTask(tasks[0], lessons, tasks)), '1b');
  assert.equal(name(afterTask(tasks[1], lessons, tasks)), 'lekcja 2');
  assert.equal(name(afterTask(task('3a', 3), lessons, [...tasks, task('3a', 3)])), null);
});

test('back to the task that was left unfinished', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a'], ['2b']), at(2, '2b'))), '2b');
});

test('the last task is done: the next undone one of that lesson, also an earlier skipped one', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses(['2a']), at(2, '2a'))), '2b');
  assert.equal(name(resumeAt(lessons, tasks, statuses(['2b', '2c']), at(2, '2c'))), '2a');
});

test('the whole lesson is done: the next lesson', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a', '1b']), at(1, '1b'))), 'lekcja 2');
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a', '1b']), at(1))), 'lekcja 2');
});

test('last seen reading a lesson: that lesson, also one without tasks', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses([]), at(2))), 'lekcja 2');
  assert.equal(name(resumeAt(lessons, tasks, statuses([]), at(3))), 'lekcja 3');
});

test('no visits known: from the furthest lesson with any work', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a', '2a']), null)), '2b');
  assert.equal(name(resumeAt(lessons, tasks, statuses([]), null)), 'lekcja 1');
});

test('a visit to a lesson that is locked again, or only to the course page, counts as none', () => {
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a']), at(9, 'x'))), '1b');
  assert.equal(name(resumeAt(lessons, tasks, statuses(['1a']), at(null))), '1b');
});

test('the last lesson is done: a task skipped earlier, and nothing when all is done', () => {
  const two = lessons.slice(0, 2);
  assert.equal(name(resumeAt(two, tasks, statuses(['1a', '2a', '2b', '2c']), at(2, '2c'))), '1b');
  assert.equal(resumeAt(two, tasks, statuses(tasks.map((t) => t.id)), at(2, '2c')), null);
  assert.equal(resumeAt([], [], new Map(), null), null);
});
