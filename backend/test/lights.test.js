import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSolution } from '../src/puzzles/lights.js';
import { puzzleRegistry } from '../src/puzzles/registry.js';
import { validate } from '../src/validation/validator.js';

const question = {
  id: 'q-lights',
  type: 'lights',
  prompt: 'Light them all',
  grid: ['011', '101', '110'],
  hints: ['secret hint'],
  journal: 'secret note',
};

test('the example is a valid question-bank entry', () => {
  assert.deepEqual(validate('questions', { questions: [question] }).errors, []);
  assert.equal(validate('questions', { questions: [{ ...question, grid: ['0x1'] }] }).errors.length > 0, true);
});

test('lights: the intended presses win, in any order', () => {
  assert.equal(puzzleRegistry.check(question, '0,4,8'), true);
  assert.equal(puzzleRegistry.check(question, '8, 0, 4'), true);
});

test('lights: a different working solution is accepted too, and double presses cancel', () => {
  assert.equal(puzzleRegistry.check(question, '0,4,8,3,3'), true);
  const other = findSolution({ ...question, grid: ['000', '000', '000'] });
  assert.equal(puzzleRegistry.check({ ...question, grid: ['000', '000', '000'] }, other.join()), true);
});

test('lights: wrong, empty, out-of-grid and malformed answers are refused', () => {
  for (const wrong of ['0,4', '4', '', '0,4,9', '0,4,-1', '0,4,x', undefined, 4, '0.5']) {
    assert.equal(puzzleRegistry.check(question, wrong), false, String(wrong));
  }
});

test('lights: findSolution returns the shortest solution', () => {
  assert.deepEqual(findSolution(question), [0, 4, 8]);
});

test('lights: the public question shows the grid and hides hints and notes', () => {
  const shown = puzzleRegistry.toPublic(question);
  assert.deepEqual(shown.grid, question.grid);
  assert.equal(JSON.stringify(shown).includes('secret'), false);
});

test('lights: problem() accepts a solvable grid and rejects broken ones', () => {
  assert.equal(puzzleRegistry.problem(question), null);
  assert.match(puzzleRegistry.problem({ ...question, grid: ['111', '111', '111'] }), /already lit/);
  assert.match(puzzleRegistry.problem({ ...question, grid: ['01', '1'] }), /same length/);
  // On a 4x4 board some patterns cannot be solved: a single dark corner lamp is one of them.
  assert.match(puzzleRegistry.problem({ ...question, grid: ['0111', '1111', '1111', '1111'] }), /no combination/);
});
