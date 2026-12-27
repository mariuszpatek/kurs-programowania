// "Kliknij w tekście" in lessons: the reader looks for something in a mail or a summary (personal data, a promise
// nobody made) by clicking fragments; each click, right or wrong, says why. Written as a ```kliknij block, format in
// click-text-data.mjs.
import { parseClickText } from './click-text-data.mjs';
import { escapeHtml } from './languages/highlight';

/** The example before mountClickTexts(): the question and the text. sync-content has already checked it. */
export function clickTextHtml(source: string): string {
  const { question, pieces } = parseClickText(source);
  return `<figure class="click-text" data-source="${escapeHtml(source)}"><figcaption>Kliknij w tekście<span class="click-text-count"></span></figcaption><p class="click-text-question">${escapeHtml(question)}</p><p class="click-text-body">${escapeHtml(pieces.map((p) => p.text).join(''))}</p></figure>`;
}

export function mountClickTexts(root: HTMLElement) {
  for (const figure of root.querySelectorAll<HTMLElement>('figure.click-text')) {
    if ('ready' in figure.dataset) continue;
    figure.dataset.ready = '';
    mount(figure);
  }
}

function mount(figure: HTMLElement) {
  const { pieces } = parseClickText(figure.dataset.source ?? '');
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const count = figure.querySelector<HTMLElement>('.click-text-count')!;
  const note = el('p', 'click-text-note', 'Podkreślone fragmenty da się kliknąć. Nie wszystkie są właściwe.');
  note.setAttribute('aria-live', 'polite');
  const reveal = Object.assign(el('button', 'ghost', 'Pokaż resztę'), { type: 'button' });
  const all = pieces.filter((p) => p.hit).length;
  const hits: HTMLElement[] = [];

  function mark(button: HTMLElement, hit: boolean) {
    button.classList.add(hit ? 'hit' : 'miss');
    // the colour alone would not reach everyone
    button.setAttribute('aria-label', `${button.textContent}: ${hit ? 'trafione' : 'to może zostać'}`);
    const found = hits.filter((b) => b.classList.contains('hit')).length;
    count.textContent = `znalezione: ${found} z ${all}`;
    reveal.hidden = found === all;
  }

  figure.querySelector('.click-text-body')!.replaceChildren(
    ...pieces.map(({ text, hit, note: why }) => {
      if (hit === undefined) return document.createTextNode(text);
      // not a <button>: a browser keeps a button in one box, which breaks the lines of the text around it
      const button = Object.assign(el('span', 'click-text-fragment', text), { tabIndex: 0 });
      button.setAttribute('role', 'button');
      if (hit) hits.push(button);
      button.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        button.click();
      });
      button.addEventListener('click', () => {
        mark(button, hit);
        note.replaceChildren(el('strong', '', hit ? 'Trafione. ' : 'To może zostać. '), why ?? '');
      });
      return button;
    }),
  );
  reveal.addEventListener('click', () => {
    for (const button of hits) mark(button, true);
    note.textContent = 'Zaznaczone jest wszystko, czego trzeba było szukać. Kliknij fragment, żeby zobaczyć dlaczego.';
  });
  // how many there are is a part of the exercise, so the total shows only after the first click
  count.textContent = 'znalezione: 0';
  figure.append(note, reveal);
}
