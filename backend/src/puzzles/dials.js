import { publicBase } from './publicQuestion.js';

/**
 * Number-dials puzzle: a row of lamps, lanterns or lock wheels; the team sets a
 * number on each one that is not fixed. The answer is those numbers, in the
 * order of the dials, separated by commas.
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

const SEPARATOR = ',';
const WHOLE_NUMBER = /^\d+$/;

/** A dial with `fixed` text only displays something; the others are set by the team. */
const adjustable = (question) => question.dials.filter((dial) => dial.fixed === undefined);

/** @type {PuzzlePlugin} */
export const dials = {
  type: 'dials',

  check(question, answer) {
    if (typeof answer !== 'string') return false;
    const parts = answer.split(SEPARATOR).map((part) => part.trim());
    if (parts.length !== question.correctValues.length) return false;
    return parts.every((part, i) => WHOLE_NUMBER.test(part) && Number(part) === question.correctValues[i]);
  },

  /** The dials are shown; `correctValues` stays on the server. */
  toPublic(question) {
    return { ...publicBase(question), dials: question.dials.map((dial) => ({ ...dial })) };
  },

  problem(question) {
    const open = adjustable(question);
    if (open.length !== question.correctValues.length) return 'correctValues needs one number for every dial without "fixed"';
    const reachable = open.every((dial, i) => question.correctValues[i] >= dial.min && question.correctValues[i] <= dial.max);
    return reachable ? null : 'a correct value is outside its dial\'s min and max';
  },
};
