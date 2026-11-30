import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puzzleRegistry } from '../src/puzzles/registry.js';
import { validate } from '../src/validation/validator.js';

const orderQuestion = {
  id: 'q-order',
  type: 'order',
  prompt: 'Put them in order',
  items: [{ id: 'b', text: 'B' }, { id: 'a', text: 'A' }, { id: 'c', text: 'C' }],
  correctOrder: ['a', 'b', 'c'],
  hints: ['secret hint'],
  journal: 'secret note',
};

const dialsQuestion = {
  id: 'q-dials',
  type: 'dials',
  prompt: 'Set the numbers',
  pieces: { x: { label: 'X', piece: { type: 'number', value: '12' } } },
  dials: [
    { id: 'shown', min: 0, max: 99, fixed: '{x}' },
    { id: 'one', min: 0, max: 99 },
    { id: 'two', min: 0, max: 99 },
  ],
  correctValues: [14, 48],
};

test('both example questions are valid question-bank entries', () => {
  assert.deepEqual(validate('questions', { questions: [orderQuestion, dialsQuestion] }).errors, []);
});

test('order: only the exact order is correct', () => {
  assert.equal(puzzleRegistry.check(orderQuestion, 'a,b,c'), true);
  for (const wrong of ['b,a,c', 'a,b', 'a,b,c,c', '', undefined, 3]) {
    assert.equal(puzzleRegistry.check(orderQuestion, wrong), false, String(wrong));
  }
});

test('dials: the open dials must all match, in order', () => {
  assert.equal(puzzleRegistry.check(dialsQuestion, '14,48'), true);
  assert.equal(puzzleRegistry.check(dialsQuestion, ' 14 , 48 '), true);
  for (const wrong of ['48,14', '14', '14,48,0', '14,', ',48', '1e1,48', '', undefined]) {
    assert.equal(puzzleRegistry.check(dialsQuestion, wrong), false, String(wrong));
  }
});

test('dials: an empty answer never counts as zero', () => {
  const zero = { ...dialsQuestion, dials: [{ id: 'one', min: 0, max: 9 }], correctValues: [0] };
  assert.equal(puzzleRegistry.check(zero, ''), false);
  assert.equal(puzzleRegistry.check(zero, '0'), true);
});

test('the screen never receives answers, hints, piece values or journal notes', () => {
  for (const question of [orderQuestion, dialsQuestion]) {
    const shown = JSON.stringify(puzzleRegistry.toPublic(question));
    for (const secret of ['correctOrder', 'correctValues', 'secret hint', 'secret note', '"pieces"', '"12"']) {
      assert.ok(!shown.includes(secret), `${question.id} leaks ${secret}`);
    }
  }
});

test('a question that could never be solved is reported', () => {
  assert.equal(puzzleRegistry.problem(orderQuestion), null);
  assert.equal(puzzleRegistry.problem(dialsQuestion), null);
  assert.match(puzzleRegistry.problem({ ...orderQuestion, correctOrder: ['a', 'b'] }), /every item/);
  assert.match(puzzleRegistry.problem({ ...orderQuestion, correctOrder: ['b', 'a', 'c'] }), /must not be listed/);
  assert.match(puzzleRegistry.problem({ ...dialsQuestion, correctValues: [14] }), /one number for every dial/);
  assert.match(puzzleRegistry.problem({ ...dialsQuestion, correctValues: [14, 400] }), /outside/);
  const choice = { type: 'multiple-choice', options: [{ id: 'a' }, { id: 'b' }], correctOptionId: 'z' };
  assert.match(puzzleRegistry.problem(choice), /not one of the options/);
});
