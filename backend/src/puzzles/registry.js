import { multipleChoice } from './multipleChoice.js';
import { textInput } from './textInput.js';

/**
 * A puzzle type on the server. The engine only ever talks to this shape, so a
 * new type is a new file plus one line in BUILT_IN_PUZZLES.
 * @typedef {object} PuzzlePlugin
 * @property {string} type  Matches the `type` field in the question files.
 * @property {(question: any, answer: unknown) => boolean} check  Is this answer correct?
 * @property {(question: any) => object} toPublic  The question as the browser may see it (no answers).
 */

/** The single place where puzzle types are listed. */
const BUILT_IN_PUZZLES = [multipleChoice, textInput];

/**
 * @param {PuzzlePlugin[]} plugins
 */
export function createRegistry(plugins = BUILT_IN_PUZZLES) {
  /** @type {Map<string, PuzzlePlugin>} */
  const byType = new Map();

  for (const plugin of plugins) {
    if (byType.has(plugin.type)) {
      throw new Error(`Puzzle type registered twice: "${plugin.type}"`);
    }
    byType.set(plugin.type, plugin);
  }

  /** @param {string} type */
  function get(type) {
    const plugin = byType.get(type);
    if (!plugin) throw new Error(`Unknown puzzle type: "${type}"`);
    return plugin;
  }

  return {
    get,
    has: (type) => byType.has(type),
    types: () => [...byType.keys()],
    check: (question, answer) => get(question.type).check(question, answer),
    toPublic: (question) => get(question.type).toPublic(question),
  };
}

/** The registry the engine uses. Tests can build their own with createRegistry(). */
export const puzzleRegistry = createRegistry();
