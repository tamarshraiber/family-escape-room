import { normalizeAnswer } from './textInput.js';
import { publicBase } from './publicQuestion.js';

/**
 * Numbers that turn into letters: every step is a small sum whose result is a
 * number, the number is a place in the alphabet, and the team arranges the
 * letters into the secret word. The answer is the numbers in step order, a bar,
 * then the word the team built: "8,4,2,10|ביחד".
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

const NUMBER_SEPARATOR = ',';
const PART_SEPARATOR = '|';
const NUMBER_FORMAT = /^\d{1,3}$/;

/** The alphabet as single letters, so that "place 1" is the first one. */
const lettersOf = (alphabet) => [...alphabet];

/** @type {PuzzlePlugin} */
export const numberLetters = {
  type: 'number-letters',

  check(question, answer) {
    if (typeof answer !== 'string') return false;
    const [numberPart, word, ...extra] = answer.split(PART_SEPARATOR);
    if (word === undefined || extra.length > 0) return false;
    const given = numberPart.split(NUMBER_SEPARATOR).map((text) => text.trim());
    if (given.length !== question.numbers.length || !given.every((text) => NUMBER_FORMAT.test(text))) return false;
    if (!given.every((text, i) => Number(text) === question.numbers[i])) return false;
    return normalizeAnswer(word) === normalizeAnswer(question.word);
  },

  /** The steps and the alphabet are shown; the numbers and the word stay on the server. */
  toPublic(question) {
    return { ...publicBase(question), steps: [...question.steps], alphabet: question.alphabet };
  },

  problem(question) {
    const letters = lettersOf(question.alphabet);
    if (question.steps.length !== question.numbers.length) return 'steps and numbers must be the same length';
    if (question.numbers.some((n) => n < 1 || n > letters.length)) return 'every number must be a place in the alphabet';
    const made = question.numbers.map((n) => letters[n - 1]);
    const word = [...question.word];
    if ([...made].sort().join('') !== [...word].sort().join('')) return 'the steps must make exactly the letters of the word';
    if (made.join('') === word.join('')) return 'the steps must not already give the letters in the word order (nothing to arrange)';
    return null;
  },
};
