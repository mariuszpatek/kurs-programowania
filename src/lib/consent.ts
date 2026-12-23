// "Okienko zgody" in lessons: an AI that works on files asks for permission, the reader answers "Zezwól raz",
// "Zawsze zezwalaj" or "Odmów" and sees what the answer leads to. Written as a ```zgoda block, format in
// consent-data.mjs.
import { ANSWERS, parseConsent } from './consent-data.mjs';
import { escapeHtml } from './languages/highlight';

type Answer = keyof typeof ANSWERS;

/** The example before mountConsents(): the situation and what the AI asks for. sync-content has already checked it. */
export function consentHtml(source: string): string {
  const { situation, windows } = parseConsent(source);
  const requests = windows.map((w) => `<li>${escapeHtml(w.request)}</li>`).join('');
  return `<figure class="consent" data-source="${escapeHtml(source)}"><figcaption>Okienko zgody<span class="consent-count"></span></figcaption><p class="consent-situation">${escapeHtml(situation)}</p><ol class="consent-list">${requests}</ol></figure>`;
}

export function mountConsents(root: HTMLElement) {
  for (const figure of root.querySelectorAll<HTMLElement>('figure.consent')) {
    if ('ready' in figure.dataset) continue;
    figure.dataset.ready = '';
    mount(figure);
  }
}

function mount(figure: HTMLElement) {
  const { windows } = parseConsent(figure.dataset.source ?? '');
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const count = figure.querySelector<HTMLElement>('.consent-count')!;
  const request = el('p', 'consent-request');
  request.tabIndex = -1;
  const buttons = (Object.keys(ANSWERS) as Answer[]).map((answer) => {
    const button = Object.assign(el('button', 'consent-answer', ANSWERS[answer]), { type: 'button' });
    button.addEventListener('click', () => choose(answer));
    return { answer, button };
  });
  const dialog = el('div', 'consent-window');
  const row = el('div', 'consent-answers');
  row.append(...buttons.map((b) => b.button));
  dialog.append(el('p', 'consent-asks', 'AI prosi o zgodę:'), request, row);
  const note = el('p', 'consent-note');
  note.setAttribute('aria-live', 'polite');
  const next = Object.assign(el('button', 'ghost'), { type: 'button' });
  let at = 0;

  function show(index: number) {
    at = index;
    count.textContent = `${at + 1} z ${windows.length}`;
    request.textContent = windows[at].request;
    for (const { button } of buttons) {
      button.className = 'consent-answer';
      button.setAttribute('aria-pressed', 'false');
    }
    note.textContent = 'Kliknij odpowiedź i zobacz skutek. Możesz sprawdzić wszystkie trzy.';
    next.textContent = at + 1 < windows.length ? 'Następne okienko' : 'Zacznij od początku';
    next.hidden = true;
  }

  function choose(answer: Answer) {
    const { good, note: effect } = windows[at].answers[answer];
    for (const b of buttons) {
      const chosen = b.answer === answer;
      b.button.className = `consent-answer${chosen ? (good ? ' good' : ' bad') : ''}`;
      b.button.setAttribute('aria-pressed', String(chosen));
    }
    // the colour alone would not reach everyone
    note.replaceChildren(el('strong', '', good ? 'Rozsądnie. ' : 'Lepiej inaczej. '), effect);
    next.hidden = windows.length === 1;
  }

  next.addEventListener('click', () => {
    show((at + 1) % windows.length);
    request.focus({ preventScroll: true });
  });
  show(0);
  figure.querySelector('.consent-list')!.replaceWith(dialog, note, next);
}
