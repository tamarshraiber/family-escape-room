import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puzzleRegistry } from '../src/puzzles/registry.js';
import { validate } from '../src/validation/validator.js';

const question = {
  id: 'q-letters',
  type: 'number-letters',
  prompt: 'Say the secret word',
  steps: ['four times two', 'nine minus five', 'one plus one', 'five times two'],
  numbers: [8, 4, 2, 10],
  alphabet: 'אבגדהוזחטיכל',
  word: 'ביחד',
  hints: ['secret hint'],
  journal: 'secret note',
};

test('the example question is a valid question-bank entry with nothing to fix', () => {
  assert.deepEqual(validate('questions', { questions: [question] }).errors, []);
  assert.equal(puzzleRegistry.problem(question), null);
});

test('only the right numbers and the right word together are correct', () => {
  assert.equal(puzzleRegistry.check(question, '8,4,2,10|ביחד'), true);
  assert.equal(puzzleRegistry.check(question, ' 8 , 4 , 2 , 10 |ביחד'), true);
  for (const wrong of ['8,4,2,10|חדבי', '8,4,2,10|', '8,4,2|ביחד', '8,4,2,10,1|ביחד', '4,8,2,10|ביחד', '8,4,2,1e1|ביחד', '8,4,2,10', '8,4,2,10|ביחד|x', '', undefined, 7]) {
    assert.equal(puzzleRegistry.check(question, wrong), false, String(wrong));
  }
});

test('the screen gets the steps and the alphabet, never the numbers, the word, hints or notes', () => {
  const shown = puzzleRegistry.toPublic(question);
  assert.deepEqual(shown.steps, question.steps);
  assert.equal(shown.alphabet, question.alphabet);
  const text = JSON.stringify(shown);
  for (const secret of ['numbers', 'ביחד', 'secret hint', 'secret note', '"word"']) {
    assert.ok(!text.includes(secret), `leaks ${secret}`);
  }
});

test('a question that could never be played right is reported', () => {
  const problem = (change) => puzzleRegistry.problem({ ...question, ...change });
  assert.match(problem({ numbers: [8, 4, 2] }), /same length/);
  assert.match(problem({ numbers: [8, 4, 2, 99] }), /place in the alphabet/);
  assert.match(problem({ word: 'ביחדה' }), /exactly the letters/);
  // steps that already give the letters in word order leave nothing to arrange
  assert.match(problem({ numbers: [2, 10, 8, 4] }), /nothing to arrange/);
});
