import { test } from 'vitest';
import assert from 'node:assert/strict';
import { allRows } from '../src/lib/paging.ts';

/** A table behind an API that never gives more than 1000 rows at once, like Supabase. */
const table = (count: number) => async (from: number, to: number) => ({
  data: Array.from({ length: count }, (_, i) => i).slice(from, Math.min(to + 1, from + 1000)),
  error: null,
});

test('more rows than one answer holds: all of them come back, in order', async () => {
  const { data } = await allRows(table(2300));
  assert.equal(data.length, 2300);
  assert.deepEqual([data[0], data[1000], data[2299]], [0, 1000, 2299]);
});

test('exactly one full page is not read twice', async () => {
  assert.equal((await allRows(table(1000))).data.length, 1000);
});

test('an error on a later page is reported, not hidden as a shorter list', async () => {
  const { error } = await allRows(async (from) => (from ? { data: null, error: { message: 'padło' } } : table(2000)(0, 999)));
  assert.equal(error?.message, 'padło');
});
