import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, ValidationError } from '../src/validation/validator.js';

test('accepts a valid piece', () => {
  assert.doesNotThrow(() => validate('piece', { kind: 'digit', value: '7' }, 'piece'));
});

test('rejects an unknown piece kind', () => {
  assert.throws(() => validate('piece', { kind: 'animal', value: 'x' }, 'piece'), ValidationError);
});

test('reports every problem and the label', () => {
  try {
    validate('piece', { kind: 'animal', extra: 1 }, 'my-file.json');
    assert.fail('should have thrown');
  } catch (err) {
    assert.ok(err instanceof ValidationError);
    assert.match(err.message, /^my-file\.json:/);
    assert.ok(err.problems.length >= 3, err.message);
    assert.ok(err.problems.some((p) => p.includes('unknown property "extra"')));
  }
});

test('throws a plain error for an unknown schema name', () => {
  assert.throws(() => validate('nope', {}, 'x'), /Unknown schema/);
});

test('manifest rejects an id that is not a slug', () => {
  const manifest = { id: 'Bad Id', title: { en: 'T' }, description: { en: 'D' }, languages: ['en'] };
  assert.throws(() => validate('manifest', manifest, 'manifest'), ValidationError);
});

test('story requires at least one stop', () => {
  const story = { intro: { textKey: 'a' }, stops: [], finale: { textKey: 'b' } };
  assert.throws(() => validate('story', story, 'story'), ValidationError);
});

test('questions accept any puzzle-specific data object', () => {
  const bank = [
    { id: 'q1', type: 'multipleChoice', category: 'animals', level: 'easy', age: { min: 5, max: 7 }, prompt: 'P', data: { x: 1 } },
  ];
  assert.doesNotThrow(() => validate('questions', bank, 'questions'));
});
