import { beforeEach, expect, test, vi } from 'vitest';

// the database answers with `answer.error`; everything else is the real code
const answer = vi.hoisted(() => ({ error: null as { message: string } | null }));
vi.mock('../src/lib/supabase', () => ({
  supabase: { from: () => ({ insert: async () => ({ error: answer.error }) }) },
  currentUser: async () => null,
}));

import { saveAttempt } from '../src/lib/progress.ts';

let announced: unknown[];
beforeEach(() => {
  announced = [];
  const page = new EventTarget();
  page.addEventListener('kurs:attempt', (e) => announced.push((e as CustomEvent).detail));
  vi.stubGlobal('window', page);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

test('a saved attempt is announced to the page', async () => {
  answer.error = null;
  expect(await saveAttempt('z1', 'print(1)', true, [])).toBe(true);
  expect(announced).toEqual([{ taskId: 'z1', passed: true }]);
});

test('an attempt the database did not take is reported back and not announced as done', async () => {
  answer.error = { message: 'awaria' };
  expect(await saveAttempt('z1', 'print(1)', true, [])).toBe(false);
  expect(announced).toEqual([]);
});
