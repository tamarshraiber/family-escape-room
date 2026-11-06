import { publicBase } from './publicQuestion.js';

/**
 * Typed-answer puzzle (a number or a word).
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

// Hebrew vowel and cantillation marks: people may type or paste them, but they
// should not make a right answer wrong.
const HEBREW_MARKS = /[֑-ׇ]/g;
const WHITESPACE_RUNS = /\s+/g;

/**
 * Makes two spellings comparable: same Unicode form, no vowel marks,
 * one space between words, case-insensitive.
 * @param {string} text
 */
export function normalizeAnswer(text) {
  return text
    .normalize('NFC')
    .replace(HEBREW_MARKS, '')
    .replace(WHITESPACE_RUNS, ' ')
    .trim()
    .toLocaleLowerCase();
}

/** @type {PuzzlePlugin} */
export const textInput = {
  type: 'input',

  /** Correct if it matches any accepted spelling after normalizing both sides. */
  check(question, answer) {
    if (typeof answer !== 'string') return false;
    const given = normalizeAnswer(answer);
    if (given === '') return false;
    return question.acceptedAnswers.some((accepted) => normalizeAnswer(accepted) === given);
  },

  /** Only the prompt is shown; `acceptedAnswers` stays on the server. */
  toPublic(question) {
    return publicBase(question);
  },
};
