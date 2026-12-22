// A task where the student writes a prompt (kind: prompt), components/PromptTask.astro. The edge function
// `prompt-task` sends the prompt to the model, grades the answer and saves both; this page reads them back from
// lms_prompt_runs, so every version is there after a reload and on another computer.
import type { Graded } from '../../supabase/functions/_shared/prompt-key.mjs';
import { supabase, currentUser } from './supabase';
import { loadDraft, saveDraft } from './progress';
import { renderUntrustedMarkdown } from './markdown';
import { taskState } from './state';

export type Grade = { criteria: Graded[]; advice: string };
type Run = { id: string; prompt: string; reply: string; model: string; grade: Grade | null; passed: boolean | null; created_at: string };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
};

/** The criteria with ✓ and ✗; also used by the dashboard. */
export function gradeList(grade: Grade): HTMLElement {
  const list = el('ul', '', 'version-grade');
  for (const c of grade.criteria) {
    const item = el('li');
    const mark = c.ok ? '✓ ' : c.must ? '✗ ' : '○ ';
    item.append(el('span', mark, c.ok ? 'criterion-ok' : c.must ? 'criterion-no' : 'criterion-extra'), el('strong', c.name), `${c.must ? '' : ' (dodatkowo)'}: ${c.comment}`);
    list.append(item);
  }
  return list;
}

export async function mountPromptTask(root: HTMLElement, task: { id: string }) {
  const field = root.querySelector<HTMLTextAreaElement>('textarea')!;
  const send = root.querySelector<HTMLButtonElement>('.send')!;
  const status = root.querySelector<HTMLElement>('.status')!;
  const [newest, rest] = root.querySelectorAll<HTMLElement>('.versions');
  const older = root.querySelector<HTMLDetailsElement>('.older')!;
  let runs: Run[] = [];
  root.hidden = false;

  /** What Kodek is told about the page. */
  function tellKodek() {
    taskState.code = field.value;
    const last = runs[0];
    if (!last) return;
    const grade = last.grade?.criteria.map((c) => `${c.ok ? 'spełnione' : 'niespełnione'}: ${c.name}. ${c.comment}`).join('\n');
    taskState.lastResult = `Ostatnio wysłane polecenie:\n${last.prompt}\n\nOdpowiedź modelu:\n${last.reply}\n\n${grade ? `Ocena:\n${grade}` : 'Jeszcze bez oceny.'}`;
  }

  async function call(body: Record<string, unknown>): Promise<{ run?: Run; error?: string }> {
    const { data, error } = await supabase.functions.invoke('prompt-task', { body: { taskId: task.id, ...body } });
    if (!error && data?.run) return data;
    const message = await (error as any)?.context?.json?.().then((b: any) => b?.error).catch(() => null);
    return { error: message ?? 'Nie udało się połączyć. Spróbuj za chwilę.' };
  }

  function card(run: Run, number: number) {
    const box = el('section', '', 'version');
    const reply = el('div', '', 'version-reply');
    reply.innerHTML = renderUntrustedMarkdown(run.reply);
    box.append(el('p', `Wersja ${number}`, 'eyebrow'), el('p', run.prompt, 'version-prompt'), el('p', `Odpowiedź modelu (${run.model})`, 'version-label'), reply);
    if (run.grade) {
      box.append(
        el('p', 'Ocena', 'version-label'),
        el('p', '', ''),
        gradeList(run.grade),
        el('p', run.grade.advice),
      );
      box.children[5].append(el('strong', run.passed ? 'Zaliczone.' : 'Jeszcze nie. Popraw polecenie i wyślij je jeszcze raz.'));
      return box;
    }
    const grade = el('button', 'Oceń', 'grade');
    const info = el('span', '', 'muted');
    info.setAttribute('role', 'status');
    grade.type = 'button';
    grade.addEventListener('click', async () => {
      grade.disabled = true;
      info.textContent = ' Oceniam, to potrwa kilka sekund…';
      const { run: graded, error } = await call({ action: 'grade', runId: run.id });
      if (!graded) {
        grade.disabled = false;
        info.textContent = ` ${error}`;
        return;
      }
      runs = runs.map((r) => (r.id === graded.id ? graded : r));
      show();
      window.dispatchEvent(new CustomEvent('kurs:attempt', { detail: { taskId: task.id, passed: Boolean(graded.passed) } }));
    });
    box.append(grade, info);
    return box;
  }

  function show() {
    const cards = runs.map((run, i) => card(run, runs.length - i));
    // the older of the two on the left, so they read from left to right
    newest.replaceChildren(...cards.slice(0, 2).reverse());
    rest.replaceChildren(...cards.slice(2));
    older.hidden = cards.length <= 2;
    older.querySelector('summary')!.textContent = `Wcześniejsze wersje (${cards.length - 2})`;
    tellKodek();
  }

  field.addEventListener('input', () => {
    saveDraft(task.id, field.value);
    tellKodek();
  });

  send.addEventListener('click', async () => {
    const prompt = field.value.trim();
    if (!prompt) {
      status.textContent = 'Najpierw napisz polecenie.';
      return field.focus();
    }
    send.disabled = true;
    status.textContent = 'Model pisze odpowiedź…';
    const { run, error } = await call({ action: 'run', prompt });
    send.disabled = false;
    status.textContent = run ? 'Odpowiedź jest pod spodem. Przeczytaj ją, zanim klikniesz „Oceń”.' : error!;
    if (!run) return;
    runs = [run, ...runs];
    show();
  });

  const user = await currentUser();
  if (user) {
    // a teacher can read everyone's, so filter by self
    const { data } = await supabase
      .from('lms_prompt_runs')
      .select('id, prompt, reply, model, grade, passed, created_at')
      .eq('user_id', user.id)
      .eq('task_id', task.id)
      .order('created_at', { ascending: false })
      .limit(50);
    // sent while the list was loading
    const known = new Set(runs.map((r) => r.id));
    runs = [...runs, ...((data ?? []) as Run[]).filter((r) => !known.has(r.id))];
  }
  if (!field.value) field.value = loadDraft(task.id) ?? runs[0]?.prompt ?? '';
  show();
}
