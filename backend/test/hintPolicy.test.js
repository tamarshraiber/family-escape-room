import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHintPolicy } from '../src/engine/hintPolicy.js';
import { sample } from './helpers.js';

const settings = sample.config.hints; // first after 90 s, then every 60 s
const hints = ['h1', 'h2', 'h3'];

function setup(policy) {
  let time = 0;
  const hintPolicy = createHintPolicy({ policy, settings, now: () => time });
  return { hintPolicy, advanceSeconds: (s) => { time += s * 1000; } };
}

test('off: nothing is ever given', () => {
  const { hintPolicy, advanceSeconds } = setup({ mode: 'off', maxHints: 5 });
  hintPolicy.startPuzzle('p1', hints);
  advanceSeconds(1000);
  assert.deepEqual(hintPolicy.request(), { granted: false, reason: 'hints-off' });
  assert.deepEqual(hintPolicy.poll(), { granted: false, reason: 'hints-off' });
});

test('on request: hints come in order with their numbers', () => {
  const { hintPolicy } = setup({ mode: 'on-request', maxHints: 5 });
  hintPolicy.startPuzzle('p1', hints);
  assert.deepEqual(hintPolicy.request(), { granted: true, hint: { puzzleId: 'p1', hintNumber: 1, text: 'h1' } });
  assert.equal(hintPolicy.request().hint.text, 'h2');
});

test('on request: no hints appear by themselves', () => {
  const { hintPolicy, advanceSeconds } = setup({ mode: 'on-request', maxHints: 5 });
  hintPolicy.startPuzzle('p1', hints);
  advanceSeconds(1000);
  assert.equal(hintPolicy.poll().granted, false);
});

test('stops when the puzzle has no more hints', () => {
  const { hintPolicy } = setup({ mode: 'on-request', maxHints: 10 });
  hintPolicy.startPuzzle('p1', ['only']);
  hintPolicy.request();
  assert.deepEqual(hintPolicy.request(), { granted: false, reason: 'no-more-hints' });
});

test('the game-wide limit holds across puzzles', () => {
  const { hintPolicy } = setup({ mode: 'on-request', maxHints: 2 });
  hintPolicy.startPuzzle('p1', hints);
  hintPolicy.request();
  hintPolicy.startPuzzle('p2', hints);
  assert.equal(hintPolicy.request().hint.hintNumber, 1); // numbering restarts for each puzzle
  assert.deepEqual(hintPolicy.request(), { granted: false, reason: 'game-limit-reached' });
  assert.equal(hintPolicy.hintsUsedInGame(), 2);
});

test('a limit of zero blocks every hint', () => {
  const { hintPolicy } = setup({ mode: 'on-request', maxHints: 0 });
  hintPolicy.startPuzzle('p1', hints);
  assert.equal(hintPolicy.request().reason, 'game-limit-reached');
});

test('automatic: first hint after the first wait, then one per repeat wait', () => {
  const { hintPolicy, advanceSeconds } = setup({ mode: 'automatic', maxHints: 5 });
  hintPolicy.startPuzzle('p1', hints);
  advanceSeconds(89);
  assert.deepEqual(hintPolicy.poll(), { granted: false, reason: 'not-yet' });
  advanceSeconds(1);
  assert.equal(hintPolicy.poll().hint.text, 'h1');
  advanceSeconds(59);
  assert.equal(hintPolicy.poll().granted, false);
  advanceSeconds(1);
  assert.equal(hintPolicy.poll().hint.text, 'h2');
});

test('automatic: a new puzzle restarts the wait, and requests are not used', () => {
  const { hintPolicy, advanceSeconds } = setup({ mode: 'automatic', maxHints: 5 });
  hintPolicy.startPuzzle('p1', hints);
  advanceSeconds(100);
  hintPolicy.startPuzzle('p2', hints);
  assert.equal(hintPolicy.poll().granted, false);
  assert.deepEqual(hintPolicy.request(), { granted: false, reason: 'automatic-only' });
});

test('automatic: respects the game-wide limit', () => {
  const { hintPolicy, advanceSeconds } = setup({ mode: 'automatic', maxHints: 1 });
  hintPolicy.startPuzzle('p1', hints);
  advanceSeconds(90);
  assert.equal(hintPolicy.poll().granted, true);
  advanceSeconds(500);
  assert.equal(hintPolicy.poll().reason, 'game-limit-reached');
});

test('no puzzle on screen means no hint', () => {
  const { hintPolicy } = setup({ mode: 'on-request', maxHints: 5 });
  assert.equal(hintPolicy.request().reason, 'no-active-puzzle');
});

test('bad policies are rejected', () => {
  assert.throws(() => createHintPolicy({ policy: { mode: 'always', maxHints: 1 }, settings }), /Unknown hint mode/);
  assert.throws(() => createHintPolicy({ policy: { mode: 'off', maxHints: -1 }, settings }), /maxHints/);
});
