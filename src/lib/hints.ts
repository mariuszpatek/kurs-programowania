// Graded hints under a task, opened one by one; hint-rules.ts says when each of them unlocks.
// Opened hints are saved in lms_hint_views, so the teacher sees them in the dashboard and they stay
// open on another computer; this browser also remembers them in case saving fails.
import { supabase, currentUser } from './supabase';
import { renderMarkdown } from './markdown';
import { availableHints, lockedHintText } from './hint-rules';
import { taskState } from './state';

const openedKey = (taskId: string) => `kurs:hints:${taskId}`;

function loadOpened(taskId: string): number {
  try {
    return Number(localStorage.getItem(openedKey(taskId))) || 0;
  } catch {
    return 0;
  }
}

function saveOpened(taskId: string, count: number) {
  try {
    localStorage.setItem(openedKey(taskId), String(count));
  } catch {
    // private mode: opened hints are simply not remembered
  }
}

export async function mountHints(root: HTMLElement, task: { id: string; kind: string; hints: string[] }, isTeacher: boolean) {
  if (!task.hints?.length) return;
  const user = await currentUser();
  const { data } = user
    ? await supabase.from('lms_attempts').select('passed').eq('user_id', user.id).eq('task_id', task.id)
    : { data: [] };
  let failed = (data ?? []).filter((a) => !a.passed).length;
  let passed = (data ?? []).some((a) => a.passed);
  const { data: views } = user
    ? await supabase.from('lms_hint_views').select('hint_index').eq('user_id', user.id).eq('task_id', task.id)
    : { data: [] };
  let opened = Math.max(loadOpened(task.id), (views ?? []).length);

  const list = root.querySelector<HTMLOListElement>('.hint-list')!;
  const button = root.querySelector<HTMLButtonElement>('.hint-button')!;
  const info = root.querySelector<HTMLParagraphElement>('.hint-info')!;

  function render() {
    opened = Math.min(opened, task.hints.length);
    list.replaceChildren(
      ...task.hints.slice(0, opened).map((hint) => {
        const li = document.createElement('li');
        li.innerHTML = renderMarkdown(hint);
        return li;
      }),
    );
    const available = availableHints({ total: task.hints.length, kind: task.kind, failed, passed, isTeacher });
    taskState.hintsAvailable = available;
    const canOpen = opened < available;
    button.hidden = !canOpen;
    button.textContent = `Pokaż podpowiedź ${opened + 1} z ${task.hints.length}`;
    info.textContent = canOpen || opened >= task.hints.length ? '' : lockedHintText(opened, failed);
    info.hidden = !info.textContent;
  }

  button.addEventListener('click', async () => {
    opened += 1;
    saveOpened(task.id, opened);
    render();
    // for the teacher's dashboard; a repeated click on another device is simply ignored
    const { error } = await supabase
      .from('lms_hint_views')
      .upsert({ task_id: task.id, hint_index: opened - 1 }, { onConflict: 'user_id,task_id,hint_index', ignoreDuplicates: true });
    if (error) console.warn('Hint view not saved', error);
  });
  // saveAttempt() announces every check, so hints unlock without reloading the page
  window.addEventListener('kurs:attempt', (e) => {
    const detail = (e as CustomEvent<{ taskId: string; passed: boolean }>).detail;
    if (detail.taskId !== task.id) return;
    if (detail.passed) passed = true;
    else failed += 1;
    render();
  });
  render();
  root.hidden = false;
}
