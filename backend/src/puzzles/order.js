import { publicBase } from './publicQuestion.js';

/**
 * Ordering puzzle: the team puts every item in the right place (cubs on horses,
 * levers in pulling order, track pieces). The answer is the item ids in order,
 * separated by commas.
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

const SEPARATOR = ',';

/** @type {PuzzlePlugin} */
export const order = {
  type: 'order',

  check(question, answer) {
    return typeof answer === 'string' && answer === question.correctOrder.join(SEPARATOR);
  },

  /** Items are shown in the order the file lists them; `correctOrder` stays on the server. */
  toPublic(question) {
    return { ...publicBase(question), items: question.items.map((item) => ({ ...item })) };
  },

  problem(question) {
    const ids = question.items.map((item) => item.id);
    const same = ids.length === question.correctOrder.length && ids.every((id) => question.correctOrder.includes(id));
    if (!same || new Set(ids).size !== ids.length) return 'correctOrder must list every item id exactly once';
    if (ids.join() === question.correctOrder.join()) return 'items must not be listed in the correct order (the screen shows them as listed)';
    return null;
  },
};
