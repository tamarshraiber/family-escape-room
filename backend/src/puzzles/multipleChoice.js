import { publicBase } from './publicQuestion.js';

/**
 * Multiple-choice puzzle: the player picks one option by its id.
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

/** @type {PuzzlePlugin} */
export const multipleChoice = {
  type: 'multiple-choice',

  /** The answer is the chosen option id. Anything else is simply wrong. */
  check(question, answer) {
    return typeof answer === 'string' && answer === question.correctOptionId;
  },

  /** Options are shown; `correctOptionId` stays on the server. */
  toPublic(question) {
    return { ...publicBase(question), options: question.options.map(({ id, text }) => ({ id, text })) };
  },
};
