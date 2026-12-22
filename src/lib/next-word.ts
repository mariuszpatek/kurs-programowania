// "Następne słowo" in lessons: a sentence that grows word by word, the way a language model writes. The reader
// clicks one of a few likely words (or draws one as the model would) and sees that a made-up ending reads just as
// smoothly as a true one. Written as a ```słowo block, format in next-word-tree.mjs; nothing goes to a real model.
import { append, parseNextWord, pickWeighted } from './next-word-tree.mjs';
import { escapeHtml } from './languages/highlight';

type Tree = ReturnType<typeof parseNextWord>;
type Word = Tree['next'][number];

/** The example before mountNextWords(): the sentence so far. sync-content has already checked the text. */
export function nextWordHtml(text: string): string {
  return `<figure class="next-word" data-tree="${escapeHtml(text)}"><figcaption>Następne słowo<span>procenty przykładowe</span></figcaption></figure>`;
}

export function mountNextWords(root: HTMLElement) {
  for (const figure of root.querySelectorAll<HTMLElement>('figure.next-word')) {
    if ('ready' in figure.dataset) continue;
    figure.dataset.ready = '';
    mount(figure, parseNextWord(figure.dataset.tree ?? ''));
  }
}

function mount(figure: HTMLElement, tree: Tree) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const sentence = el('p', 'next-word-sentence');
  sentence.setAttribute('aria-live', 'polite');
  const choices = el('div', 'next-word-choices');
  const note = el('p', 'next-word-note');
  const actions = el('div', 'next-word-actions');
  const draw = Object.assign(el('button', '', 'Wylosuj jak model'), { type: 'button' });
  const again = Object.assign(el('button', 'ghost', 'Od nowa'), { type: 'button' });
  actions.append(draw, again);
  figure.append(sentence, choices, note, actions);

  let picked: Word[] = [];

  function pick(word: Word) {
    picked.push(word);
    show();
    // the clicked button is gone: the keyboard goes on from the next choice
    (choices.querySelector('button') ?? again).focus({ preventScroll: true });
  }

  function show() {
    const place: Tree | Word = picked.at(-1) ?? tree;
    sentence.replaceChildren(tree.start);
    for (const word of picked) {
      const mark = el('mark', '', word.text);
      sentence.append(append('', word.text) === word.text ? '' : ' ', mark);
    }
    const ended = !place.next.length;
    if (!ended) sentence.append(' ', el('span', 'next-word-caret'));
    choices.replaceChildren(
      ...place.next.map((word) => {
        const button = Object.assign(el('button', 'next-word-choice'), { type: 'button' });
        button.style.setProperty('--share', `${word.percent}%`);
        button.append(el('span', '', word.text), el('span', 'next-word-percent', `${word.percent}%`));
        button.addEventListener('click', () => pick(word));
        return button;
      }),
    );
    const rest = 100 - place.next.reduce((sum, word) => sum + word.percent, 0);
    if (!ended && rest > 0) choices.append(el('span', 'next-word-rest', `inne słowa: ${rest}%`));
    note.textContent = ended ? (picked.at(-1)?.note ?? tree.note ?? '') : '';
    note.hidden = !note.textContent;
    draw.hidden = ended;
    again.hidden = !picked.length;
  }

  draw.addEventListener('click', () => pick(pickWeighted((picked.at(-1) ?? tree).next, Math.random())));
  again.addEventListener('click', () => {
    picked = [];
    show();
    choices.querySelector('button')?.focus({ preventScroll: true });
  });
  show();
}
