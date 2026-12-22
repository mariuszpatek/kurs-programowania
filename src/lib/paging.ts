// Supabase returns at most 1000 rows per request and says nothing about the rest, so a list that grows
// with every click of every student has to be read page by page.

const PAGE = 1000;

type Page<T> = { data: T[] | null; error: { message: string } | null };

/** All rows of a query, given as `(from, to) => query.range(from, to)`. The query needs a stable order. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Page<T>>): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { data: rows, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return { data: rows, error: null };
  }
}
