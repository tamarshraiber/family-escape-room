import { publicBase } from './publicQuestion.js';

/**
 * Flipping-lamps puzzle: a grid of lamps; pressing one flips it and its four
 * neighbours (up, down, left, right). The goal is to light them all.
 * The answer is the list of pressed cells (row by row, counted from 0), separated
 * by commas. The server replays the presses on the starting grid, so any working
 * solution is accepted and no "correct answer" is stored in the question.
 * @typedef {import('./registry.js').PuzzlePlugin} PuzzlePlugin
 */

const SEPARATOR = ',';
const WHOLE_NUMBER = /^\d+$/;
const LIT = '1';

/** @param {{ grid: string[] }} question */
const sizeOf = (question) => ({ rows: question.grid.length, cols: question.grid[0].length });

/** The cells a press on `cell` flips: itself and its neighbours inside the grid. */
function affectedBy(cell, { rows, cols }) {
  const row = Math.floor(cell / cols);
  const col = cell % cols;
  const cells = [cell];
  if (row > 0) cells.push(cell - cols);
  if (row < rows - 1) cells.push(cell + cols);
  if (col > 0) cells.push(cell - 1);
  if (col < cols - 1) cells.push(cell + 1);
  return cells;
}

/** @returns {boolean[]} the starting lamps, row by row (true = lit) */
const startingLamps = (question) => question.grid.flatMap((line) => [...line].map((mark) => mark === LIT));

/** @param {boolean[]} lamps @param {number[]} presses */
function press(lamps, presses, size) {
  const result = [...lamps];
  for (const cell of presses) for (const flipped of affectedBy(cell, size)) result[flipped] = !result[flipped];
  return result;
}

/**
 * Can any set of presses light every lamp? Each press is a yes/no choice (two
 * presses cancel), so this is a system of equations over {0,1}, solved by elimination.
 */
function isSolvable(question) {
  const size = sizeOf(question);
  const count = size.rows * size.cols;
  const lamps = startingLamps(question);
  // One equation per lamp: which presses flip it, and whether it still needs flipping.
  const equations = lamps.map((lit, lamp) => ({
    flippedBy: Array.from({ length: count }, (_, cell) => affectedBy(cell, size).includes(lamp)),
    needsFlip: !lit,
  }));
  let used = 0;
  for (let cell = 0; cell < count; cell += 1) {
    const pivot = equations.findIndex((equation, i) => i >= used && equation.flippedBy[cell]);
    if (pivot === -1) continue;
    [equations[used], equations[pivot]] = [equations[pivot], equations[used]];
    for (let i = 0; i < count; i += 1) {
      if (i !== used && equations[i].flippedBy[cell]) {
        equations[i].flippedBy = equations[i].flippedBy.map((flag, c) => flag !== equations[used].flippedBy[c]);
        equations[i].needsFlip = equations[i].needsFlip !== equations[used].needsFlip;
      }
    }
    used += 1;
  }
  // An equation with no presses left that still needs a flip has no solution.
  return equations.every((equation) => equation.flippedBy.some(Boolean) || !equation.needsFlip);
}

/**
 * Do these presses (cell numbers) light every lamp of this grid? Shared with the
 * lamp boards inside scenes, so both play by exactly the same rule.
 * @param {string[]} grid @param {number[]} presses
 */
export function lightsAllOn(grid, presses) {
  const question = { grid };
  const size = sizeOf(question);
  if (!presses.every((cell) => Number.isInteger(cell) && cell >= 0 && cell < size.rows * size.cols)) return false;
  return press(startingLamps(question), presses, size).every(Boolean);
}

/** @type {PuzzlePlugin} */
export const lights = {
  type: 'lights',

  check(question, answer) {
    if (typeof answer !== 'string') return false;
    const parts = answer.split(SEPARATOR).map((part) => part.trim());
    const size = sizeOf(question);
    const count = size.rows * size.cols;
    if (!parts.every((part) => WHOLE_NUMBER.test(part) && Number(part) < count)) return false;
    return lightsAllOn(question.grid, parts.map(Number));
  },

  /** The starting grid is shown; nothing secret is in the question. */
  toPublic(question) {
    return { ...publicBase(question), grid: [...question.grid] };
  },

  problem(question) {
    if (question.grid.some((line) => line.length !== question.grid[0].length)) return 'the grid rows must all have the same length';
    if (startingLamps(question).every(Boolean)) return 'every lamp is already lit';
    return isSolvable(question) ? null : 'no combination of presses lights every lamp';
  },
};

/** Most cells for which the shortest solution is searched by trying every combination. */
const MAX_SEARCHED_CELLS = 16;

/**
 * The shortest list of presses that lights every lamp, for tests and the printed plan
 * (the game itself never needs it). Searches small grids only.
 * @returns {number[] | null}
 */
export function findSolution(question) {
  const size = sizeOf(question);
  const count = size.rows * size.cols;
  if (count > MAX_SEARCHED_CELLS) throw new Error(`findSolution searches up to ${MAX_SEARCHED_CELLS} lamps`);
  let best = null;
  for (let mask = 0; mask < 2 ** count; mask += 1) {
    const presses = [...Array(count).keys()].filter((cell) => mask & (1 << cell));
    if ((best === null || presses.length < best.length) && press(startingLamps(question), presses, size).every(Boolean)) best = presses;
  }
  return best;
}
