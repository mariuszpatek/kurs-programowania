// The text of a ```zgoda example (drawn by src/lib/consent.ts). Plain JavaScript, because
// scripts/sync-content.mjs checks the same text before it is uploaded.
//
//   Marta pisze: „Uporządkuj folder z ofertami”.        the situation, shown above every window
//   =
//   Przenieść 14 plików do folderu Archiwum             what the AI asks to do
//   + raz = Pliki zmieniają miejsce. Da się to cofnąć.  a sensible answer (+) and what it leads to
//   - zawsze = Następne przejdą bez pytania.            an answer that is not (-)
//   - odmów = Folder zostaje, jak był.
//   =
//   (the next window)
//
// Every window has all three answers, in any order, and at least one of them is sensible.

/** @typedef {'raz' | 'zawsze' | 'odmów'} Answer */
/** @typedef {{ request: string, answers: Record<Answer, { good: boolean, note: string }> }} ConsentWindow */

/** The answers in the order of the buttons. @type {Record<Answer, string>} */
export const ANSWERS = { raz: 'Zezwól raz', zawsze: 'Zawsze zezwalaj', odmów: 'Odmów' };

/** @param {string} source @returns {{ situation: string, windows: ConsentWindow[] }} */
export function parseConsent(source) {
  const [situation, ...parts] = source.split(/^=[ \t]*$/m).map((part) => part.trim());
  if (!situation || !parts.length || parts.some((part) => !part)) throw new Error('potrzebna jest sytuacja i co najmniej jedno okienko, oddzielone linijką „=”');
  return { situation, windows: parts.map(parseWindow) };
}

/** @param {string} part @returns {ConsentWindow} */
function parseWindow(part) {
  const lines = part.split('\n').map((line) => line.trim()).filter(Boolean);
  const first = lines.findIndex((line) => /^[+-] /.test(line));
  const request = lines.slice(0, first < 0 ? undefined : first).join('\n');
  if (!request) throw new Error('w okienku brakuje linijki, czego dotyczy zgoda');
  /** @type {Partial<ConsentWindow['answers']>} */
  const answers = {};
  for (const line of first < 0 ? [] : lines.slice(first)) {
    const match = line.match(/^([+-]) (raz|zawsze|odmów) = (.+)$/);
    if (!match) throw new Error(`linijka „${line}” powinna zaczynać się od „+” albo „-”, potem „raz”, „zawsze” albo „odmów”, znak „=” i skutek`);
    const answer = /** @type {Answer} */ (match[2]);
    if (answers[answer]) throw new Error(`w okienku „${request}” odpowiedź „${answer}” jest dwa razy`);
    answers[answer] = { good: match[1] === '+', note: match[3] };
  }
  const missing = Object.keys(ANSWERS).filter((answer) => !(answer in answers));
  if (missing.length) throw new Error(`w okienku „${request}” brakuje odpowiedzi: ${missing.map((a) => `„${a}”`).join(', ')}`);
  if (!Object.values(answers).some((a) => a.good)) throw new Error(`w okienku „${request}” co najmniej jedna odpowiedź musi być rozsądna („+ …”)`);
  return { request, answers: /** @type {ConsentWindow['answers']} */ (answers) };
}
