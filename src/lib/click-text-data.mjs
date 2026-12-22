// The text of a ```kliknij example (drawn by src/lib/click-text.ts). Plain JavaScript, because
// scripts/sync-content.mjs checks the same text before it is uploaded.
//
//   Kliknij to, po czym da się rozpoznać klientkę.      what to look for
//   =
//   Dzień dobry, w szafie opadły drzwi.                 the text itself, line breaks stay
//   Pozdrawiam, Ewa Maj
//   =
//   + Ewa Maj = Imię i nazwisko.                        a fragment to find and why
//   - szafie = Szafę ma wiele osób.                     a fragment that looks suspicious but is fine, and why
//
// Both kinds look the same until clicked. Each fragment must be in the text exactly once.

/** @typedef {{ text: string, hit?: boolean, note?: string }} Piece */
/** @typedef {{ question: string, pieces: Piece[] }} ClickText */

/** @param {string} source @returns {ClickText} */
export function parseClickText(source) {
  const parts = source.split(/^=[ \t]*$/m).map((part) => part.trim());
  if (parts.length !== 3 || parts.some((part) => !part)) throw new Error('potrzebne są trzy części oddzielone linijką „=”: polecenie, tekst i fragmenty');
  const [question, text, list] = parts;
  const fragments = list.split('\n').filter((line) => line.trim()).map((line) => {
    const match = line.trim().match(/^([+-]) (.+?) = (.+)$/);
    if (!match) throw new Error(`linijka „${line.trim()}” powinna wyglądać tak: „+ fragment = wyjaśnienie” albo „- fragment = wyjaśnienie”`);
    const [, sign, fragment, note] = match;
    const at = text.indexOf(fragment);
    if (at < 0) throw new Error(`fragmentu „${fragment}” nie ma w tekście`);
    if (text.indexOf(fragment, at + 1) >= 0) throw new Error(`fragment „${fragment}” jest w tekście więcej niż raz, weź dłuższy`);
    return { at, text: fragment, hit: sign === '+', note };
  });
  if (!fragments.some((f) => f.hit)) throw new Error('potrzebny jest co najmniej jeden fragment do znalezienia („+ …”)');

  /** @type {Piece[]} */
  const pieces = [];
  let end = 0;
  for (const { at, ...fragment } of fragments.sort((a, b) => a.at - b.at)) {
    if (at < end) throw new Error(`fragment „${fragment.text}” nachodzi na poprzedni`);
    if (at > end) pieces.push({ text: text.slice(end, at) });
    pieces.push(fragment);
    end = at + fragment.text.length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end) });
  return { question, pieces };
}
