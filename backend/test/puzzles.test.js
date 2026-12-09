import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, puzzleRegistry } from '../src/puzzles/registry.js';
import { normalizeAnswer } from '../src/puzzles/textInput.js';
import { validate } from '../src/validation/validator.js';

const choiceQuestion = {
  id: 'ferris-wheel-colour',
  type: 'multiple-choice',
  prompt: 'What colour is the wheel?',
  level: 1,
  hints: ['Look at the sign.'],
  options: [
    { id: 'a', text: 'Red' },
    { id: 'b', text: 'Blue' },
  ],
  correctOptionId: 'b',
};

const inputQuestion = {
  id: 'ticket-number',
  type: 'input',
  prompt: 'What number is on the ticket?',
  hints: ['Count the stars.'],
  acceptedAnswers: ['7', 'seven'],
};

test('registry lists the built-in types', () => {
  assert.deepEqual(puzzleRegistry.types().sort(), ['dials', 'input', 'lights', 'multiple-choice', 'number-letters', 'order', 'scene']);
});

test('registry rejects an unknown type and a duplicate registration', () => {
  assert.throws(() => puzzleRegistry.check({ type: 'riddle' }, 'x'), /Unknown puzzle type/);
  const plugin = { type: 'dup', check: () => true, toPublic: () => ({}) };
  assert.throws(() => createRegistry([plugin, plugin]), /twice/);
});

test('a custom registry accepts a new plugin without engine changes', () => {
  const registry = createRegistry([{ type: 'always', check: () => true, toPublic: () => ({}) }]);
  assert.equal(registry.check({ type: 'always' }, 'anything'), true);
});

test('multiple choice: right option, wrong option, bad input', () => {
  assert.equal(puzzleRegistry.check(choiceQuestion, 'b'), true);
  assert.equal(puzzleRegistry.check(choiceQuestion, 'a'), false);
  assert.equal(puzzleRegistry.check(choiceQuestion, 'zzz'), false);
  assert.equal(puzzleRegistry.check(choiceQuestion, undefined), false);
  assert.equal(puzzleRegistry.check(choiceQuestion, 2), false);
});

test('input: accepts any listed spelling, ignoring case and extra spaces', () => {
  assert.equal(puzzleRegistry.check(inputQuestion, '7'), true);
  assert.equal(puzzleRegistry.check(inputQuestion, '  Seven '), true);
  assert.equal(puzzleRegistry.check(inputQuestion, '8'), false);
});

test('input: empty or non-text answers are wrong', () => {
  assert.equal(puzzleRegistry.check(inputQuestion, ''), false);
  assert.equal(puzzleRegistry.check(inputQuestion, '   '), false);
  assert.equal(puzzleRegistry.check(inputQuestion, null), false);
  assert.equal(puzzleRegistry.check(inputQuestion, 7), false);
});

test('input: Hebrew vowel marks do not change the answer', () => {
  const question = { ...inputQuestion, acceptedAnswers: ['שלום'] };
  assert.equal(puzzleRegistry.check(question, 'שָׁלוֹם'), true);
  assert.equal(normalizeAnswer('  A   b '), 'a b');
});

test('public view never contains answers or hints', () => {
  const choice = puzzleRegistry.toPublic(choiceQuestion);
  assert.deepEqual(choice, {
    id: 'ferris-wheel-colour',
    type: 'multiple-choice',
    prompt: 'What colour is the wheel?',
    level: 1,
    options: [
      { id: 'a', text: 'Red' },
      { id: 'b', text: 'Blue' },
    ],
  });
  const input = puzzleRegistry.toPublic(inputQuestion);
  assert.deepEqual(input, { id: 'ticket-number', type: 'input', prompt: 'What number is on the ticket?' });
  const everything = JSON.stringify([choice, input]);
  assert.ok(!everything.includes('correctOptionId'));
  assert.ok(!everything.includes('acceptedAnswers'));
  assert.ok(!everything.includes('hints'));
});

test('the sample questions match the question schema', () => {
  const result = validate('questions',{ questions: [choiceQuestion, inputQuestion] });
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test('a question may set its own hint costs, and they stay off the public view', () => {
  const question = { ...inputQuestion, hintCosts: [5, 15] };
  const result = validate('questions', { questions: [question] });
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.ok(!JSON.stringify(puzzleRegistry.toPublic(question)).includes('hintCosts'));
  const bad = validate('questions', { questions: [{ ...inputQuestion, hintCosts: [-1] }] });
  assert.equal(bad.valid, false);
});
