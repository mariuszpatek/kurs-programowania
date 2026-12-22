// The text of a ```klocki example (drawn by src/lib/prompt-blocks.ts): parts of a prompt the reader switches on and
// off, and a prepared answer for every combination. Plain JavaScript, because scripts/sync-content.mjs checks it too.
//
//   Claude Haiku 5.5, 22.12.2026     which model wrote the answers and when
//   # Sytuacja                       a part of the prompt, in the order they are sent
//   Jesteśmy warsztatem mebli.
//   # Zadanie (zawsze)               the part that cannot be switched off (exactly one)
//   Napisz mail z ofertą.
//   =                                the answer with only the fixed part
//   …
//   = Sytuacja                       the answer with this part on ("= Sytuacja + Materiał" for two)
//   ! Co się zmieniło.               a comment of ours, not of the model (optional)
//   …

/** @typedef {{ name: string, text: string, fixed: boolean }} Block */
/** @typedef {{ on: string[], comment: string, text: string }} Answer */
/** @typedef {{ source: string, blocks: Block[], answers: Answer[] }} PromptBlocks */

const FIXED = ' (zawsze)';

/** @param {string} text @returns {PromptBlocks} */
export function parseBlocks(text) {
  const [source, ...lines] = text.trim().split('\n');
  if (/^[#=!]/.test(source) || !source.trim()) throw new Error('pierwsza linijka to model i data odpowiedzi, np. „Claude Haiku 5.5, 22.12.2026”');
  /** @type {Block[]} */
  const blocks = [];
  /** @type {Answer[]} */
  const answers = [];
  for (const line of lines) {
    if (line.startsWith('# ')) {
      const name = line.slice(2).trim();
      blocks.push({ name: name.replace(FIXED, ''), text: '', fixed: name.endsWith(FIXED) });
    } else if (/^=( |$)/.test(line)) {
      const names = line.slice(1).split('+').map((name) => name.trim()).filter(Boolean);
      const unknown = names.find((name) => !blocks.some((b) => b.name === name && !b.fixed));
      if (unknown) throw new Error(`odpowiedź dla nieznanego klocka „${unknown}”`);
      answers.push({ on: blocks.map((b) => b.name).filter((name) => names.includes(name)), comment: '', text: '' });
    } else {
      const place = answers.at(-1) ?? blocks.at(-1);
      if (!place) throw new Error('pod modelem i datą powinien stać klocek, np. „# Sytuacja”');
      if ('on' in place && line.startsWith('! ')) place.comment = line.slice(2).trim();
      else place.text += `${line}\n`;
    }
  }
  for (const place of [...blocks, ...answers]) place.text = place.text.trim();
  if (blocks.filter((b) => b.fixed).length !== 1) throw new Error('dokładnie jeden klocek ma mieć dopisek „(zawsze)”');
  const optional = blocks.filter((b) => !b.fixed).map((b) => b.name);
  const label = (/** @type {string[]} */ on) => on.join(' + ') || 'samego zadania';
  for (let mask = 0; mask < 2 ** optional.length; mask++) {
    const on = optional.filter((_, i) => mask & (1 << i));
    const found = answers.filter((a) => a.on.join() === on.join());
    if (found.length > 1) throw new Error(`dwa razy odpowiedź dla: ${label(on)}`);
    if (!found[0]?.text) throw new Error(`brakuje odpowiedzi dla: ${label(on)}`);
  }
  return { source: source.trim(), blocks, answers };
}

/** @param {PromptBlocks} data @param {Set<string>} on @returns {Answer} */
export const answerFor = (data, on) => /** @type {Answer} */ (data.answers.find((a) => a.on.length === on.size && a.on.every((name) => on.has(name))));

/** @param {PromptBlocks} data @param {Set<string>} on */
export const promptOf = (data, on) => data.blocks.filter((b) => b.fixed || on.has(b.name)).map((b) => b.text).join('\n\n');
