// The text of a ```słowo example as a tree (drawn by src/lib/next-word.ts). Plain JavaScript, because
// scripts/sync-content.mjs checks the same text before it is uploaded.
//
//   Drewutnia działa od              the beginning of the sentence
//   41% 1998 roku                    a possible next word (or a few) and how likely it is
//     60% i robi schody              what may come after it: two more spaces
//       = Zmyślone schody.           shown when the sentence ends here
//   33% 2005 roku
//   = Model nie zna tej firmy.       shown at every other ending
//
// Percents on one level add up to at most 100; what is left is shown as "inne słowa".

/** @typedef {{ percent: number, text: string, note?: string, next: NextWord[] }} NextWord */
/** @typedef {{ start: string, next: NextWord[], note?: string }} NextWordTree */

/** @param {string} text @returns {NextWordTree} */
export function parseNextWord(text) {
  const lines = text.split('\n').filter((line) => line.trim());
  /** @type {NextWordTree} */
  const tree = { start: (lines.shift() ?? '').trim(), next: [] };
  // open[depth] is where a line indented by `depth` belongs
  /** @type {(NextWordTree | NextWord)[]} */
  let open = [tree];
  for (const line of lines) {
    const spaces = line.length - line.trimStart().length;
    const depth = spaces / 2;
    const parent = open[depth];
    if (!parent) throw new Error(`linijka „${line.trim()}” jest źle wcięta (każdy poziom to dwie spacje więcej)`);
    const content = line.trim();
    if (content.startsWith('=')) {
      parent.note = content.slice(1).trim();
      continue;
    }
    const match = content.match(/^(\d+)%\s+(.+)$/);
    if (!match) throw new Error(`linijka „${content}” powinna wyglądać tak: „41% następne słowo”`);
    const percent = Number(match[1]);
    if (percent < 1 || percent > 100) throw new Error(`linijka „${content}”: procent od 1 do 100`);
    /** @type {NextWord} */
    const word = { percent, text: match[2], next: [] };
    parent.next.push(word);
    open = [...open.slice(0, depth + 1), word];
  }
  if (tree.next.length < 2) throw new Error(`po „${tree.start}” potrzeba co najmniej dwóch słów do wyboru`);
  checkSums(tree);
  return tree;
}

/** @param {NextWordTree | NextWord} place */
function checkSums(place) {
  const sum = place.next.reduce((total, word) => total + word.percent, 0);
  if (sum > 100) throw new Error(`słowa od „${place.next[0].text}” mają razem ${sum}%, a mogą mieć najwyżej 100%`);
  place.next.forEach(checkSums);
}

/** The sentence with the next word: punctuation sticks to the word before it.
 * @param {string} sentence @param {string} word */
export const append = (sentence, word) => (/^[.,;:?!)]/.test(word) ? sentence + word : `${sentence} ${word}`);

/** Draws a word the way a model does: a more likely one comes up more often. `random` is from 0 up to 1.
 * @param {NextWord[]} words @param {number} random @returns {NextWord} */
export function pickWeighted(words, random) {
  let left = random * words.reduce((total, word) => total + word.percent, 0);
  for (const word of words) {
    left -= word.percent;
    if (left < 0) return word;
  }
  return words[words.length - 1];
}
