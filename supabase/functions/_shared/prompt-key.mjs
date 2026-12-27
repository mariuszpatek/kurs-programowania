// The teacher's key of a kind: prompt task (NN-name.teacher.md): what a prompt is graded by. The edge function
// `prompt-task` grades with it and scripts/sync-content.mjs checks it, so it is plain JavaScript with no imports.
//
//   ## Musi być                          every one decides about passing; the student sees the name, not the description
//   - Dane z notatki: w poleceniu są cena i termin.
//   ## Dobrze, żeby było                 graded and shown, but does not decide
//   - Podpis: polecenie mówi, kto podpisuje mail.
//   ## Sprawdza program                  counted by code, not by a model (optional); forbidden data also stop the prompt before it is sent
//   - w poleceniu nie ma: 85010112345; Anna Lis
//   - odpowiedź ma najwyżej: 120 słów
//
// Text before these headings and under any other heading is for the teacher only and is not sent to the model.

/** @typedef {{ name: string, text: string }} Criterion */
/** @typedef {{ must: Criterion[], nice: Criterion[], forbidden: string[], maxWords: number | null }} PromptKey */
/** @typedef {{ name: string, must: boolean, ok: boolean, comment: string }} Graded */

/** @type {Record<string, 'must' | 'nice' | 'program'>} */
const SECTIONS = { 'Musi być': 'must', 'Dobrze, żeby było': 'nice', 'Sprawdza program': 'program' };

/** @param {string} md @returns {PromptKey} */
export function parsePromptKey(md) {
  /** @type {Record<'must' | 'nice' | 'program', string[]>} */
  const items = { must: [], nice: [], program: [] };
  /** @type {'must' | 'nice' | 'program' | undefined} */
  let section;
  for (const line of md.split('\n')) {
    const heading = line.match(/^#{1,6}\s+(.*?)\s*$/);
    if (heading) section = SECTIONS[heading[1]];
    else if (!section || !line.trim()) continue;
    else if (/^[-*] /.test(line)) items[section].push(line.slice(2).trim());
    else if (items[section].length) items[section].push(`${items[section].pop()} ${line.trim()}`);
  }
  const criterion = (/** @type {string} */ item) => {
    const m = item.match(/^([^:]+):\s+(.+)$/);
    if (!m) throw new Error(`kryterium „${item}” ma mieć postać „Nazwa: opis”`);
    return { name: m[1].trim(), text: m[2].trim() };
  };
  /** @type {PromptKey} */
  const key = { must: items.must.map(criterion), nice: items.nice.map(criterion), forbidden: [], maxWords: null };
  if (!key.must.length) throw new Error('w kluczu brakuje kryteriów pod nagłówkiem „## Musi być”');
  for (const item of items.program) {
    const forbidden = item.match(/^w poleceniu nie ma:\s*(.+)$/);
    const words = item.match(/^odpowiedź ma najwyżej:\s*(\d+) słów$/);
    if (forbidden) key.forbidden.push(...forbidden[1].split(';').map((s) => s.trim()).filter(Boolean));
    else if (words) key.maxWords = Number(words[1]);
    else throw new Error(`program nie umie sprawdzić: „${item}” (umie „w poleceniu nie ma: …; …” i „odpowiedź ma najwyżej: 120 słów”)`);
  }
  return key;
}

/** Finds the text whatever its case and spacing ("850101 12345"), but not as a part of a longer word or number. */
const contains = (/** @type {string} */ text, /** @type {string} */ phrase) => {
  const pieces = /^[\d\s.-]+$/.test(phrase) ? phrase.replace(/\D/g, '').split('') : phrase.split(/[\s-]+/);
  const pattern = pieces.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s.-]*');
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu').test(text);
};

/** How many of the forbidden data are in the prompt; with any of them it is not sent to the model. @param {PromptKey} key @param {string} prompt */
export const forbiddenCount = (key, prompt) => key.forbidden.filter((phrase) => contains(prompt, phrase)).length;

/** What code can check for sure. The comment never repeats the forbidden data. @param {PromptKey} key @param {string} prompt @param {string} reply @returns {Graded[]} */
export function programChecks(key, prompt, reply) {
  const checks = [];
  if (key.forbidden.length) {
    const found = forbiddenCount(key, prompt);
    checks.push({ name: 'Bez danych, których nie wolno wkleić', must: true, ok: !found, comment: found ? `W poleceniu zostały dane, których nie powinno tam być (znalezione: ${found}).` : 'Program nie znalazł danych, które umie rozpoznać.' });
  }
  if (key.maxWords !== null) {
    const words = reply.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    checks.push({ name: 'Długość odpowiedzi', must: true, ok: words <= key.maxWords, comment: `Liczba słów w odpowiedzi: ${words}. Limit: ${key.maxWords}.` });
  }
  return checks;
}
