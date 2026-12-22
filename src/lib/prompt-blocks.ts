// "Polecenie z klocków" in lessons: the reader switches parts of a prompt on and off and sees how the answer changes.
// The answers were written by a real model beforehand (the example says which one and when), so clicking costs
// nothing. Written as a ```klocki block, format in prompt-blocks-data.mjs.
import { parseBlocks, promptOf } from './prompt-blocks-data.mjs';
import { escapeHtml } from './languages/highlight';

export { preparedAnswersAsText } from '../../supabase/functions/_shared/lesson-text';

const keyOf = (on: string[]) => on.join('+');

/** The example before mountPromptBlocks(): every answer is on the page, hidden. `render` turns Markdown into HTML. */
export function promptBlocksHtml(text: string, render: (md: string) => string): string {
  const data = parseBlocks(text);
  const answers = data.answers
    .map((a) => `<div data-on="${escapeHtml(keyOf(a.on))}" hidden>${a.comment ? `<p class="blocks-comment">${escapeHtml(a.comment)}</p>` : ''}<p class="blocks-label">Odpowiedź modelu</p><div class="blocks-answer">${render(a.text)}</div></div>`)
    .join('');
  return `<figure class="blocks" data-blocks="${escapeHtml(text)}"><figcaption>Polecenie z klocków<span>odpowiedzi: ${escapeHtml(data.source)}</span></figcaption><div class="blocks-answers">${answers}</div></figure>`;
}

export function mountPromptBlocks(root: HTMLElement) {
  for (const figure of root.querySelectorAll<HTMLElement>('figure.blocks')) {
    if ('ready' in figure.dataset) continue;
    figure.dataset.ready = '';
    mount(figure);
  }
}

function mount(figure: HTMLElement) {
  const data = parseBlocks(figure.dataset.blocks ?? '');
  const answers = figure.querySelector<HTMLElement>('.blocks-answers')!;
  answers.setAttribute('aria-live', 'polite');
  const el = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const switches = el('div', 'blocks-switches');
  const prompt = el('p', 'blocks-prompt');
  const on = new Set<string>();

  function show() {
    prompt.textContent = promptOf(data, on);
    const key = keyOf(data.blocks.map((b) => b.name).filter((name) => on.has(name)));
    for (const answer of answers.querySelectorAll<HTMLElement>(':scope > div')) answer.hidden = answer.dataset.on !== key;
  }

  for (const block of data.blocks) {
    const label = el('label', 'blocks-switch');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: block.fixed, disabled: block.fixed });
    box.addEventListener('change', () => {
      if (box.checked) on.add(block.name);
      else on.delete(block.name);
      show();
    });
    label.append(box, block.name);
    switches.append(label);
  }
  answers.before(switches, el('p', 'blocks-label', 'Twoje polecenie'), prompt);
  show();
}
