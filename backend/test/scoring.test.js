import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreKeeper } from '../src/engine/scoring.js';
import { sample } from './helpers.js';
import { validate } from '../src/validation/validator.js';

const settings = sample.config.scoring; // puzzle +100, +1 per 10 s, hints 10/25/50, overrun 20/min

test('the sample scoring settings match the config schema', () => {
  assert.equal(validate('config', sample.config).valid, true);
});

test('an empty game scores zero with no lines', () => {
  const report = createScoreKeeper(settings).buildReport({ secondsRemaining: 0 });
  assert.deepEqual(report, {
    lines: [],
    totals: { 'puzzle-bonus': 0, 'hint-cost': 0, 'time-bonus': 0, 'overrun-penalty': 0 },
    score: 0,
  });
});

test('each solved puzzle adds one bonus line', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordPuzzleSolved('p1');
  keeper.recordPuzzleSolved('p2');
  const report = keeper.buildReport({ secondsRemaining: 0 });
  assert.equal(report.lines.length, 2);
  assert.equal(report.totals['puzzle-bonus'], 200);
  assert.equal(report.score, 200);
});

test('scoring the same puzzle twice is an error', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordPuzzleSolved('p1');
  assert.throws(() => keeper.recordPuzzleSolved('p1'), /already scored/);
});

test('hint cost depends on which hint it is for that puzzle', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordHint('p1');
  keeper.recordHint('p1');
  keeper.recordHint('p2'); // first hint of a different puzzle: back to the first cost
  const { lines } = keeper.buildReport({ secondsRemaining: 0 });
  assert.deepEqual(
    lines.map(({ puzzleId, hintNumber, amount }) => [puzzleId, hintNumber, amount]),
    [['p1', 1, -10], ['p1', 2, -25], ['p2', 1, -10]],
  );
});

test('extra hints beyond the listed costs keep the last cost', () => {
  const keeper = createScoreKeeper(settings);
  for (let i = 0; i < 5; i += 1) keeper.recordHint('p1');
  const amounts = keeper.buildReport({ secondsRemaining: 0 }).lines.map((line) => line.amount);
  assert.deepEqual(amounts, [-10, -25, -50, -50, -50]);
});

test('a puzzle can override the hint costs', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordHint('p1', [5, 5]);
  keeper.recordHint('p1', [5, 5]);
  keeper.recordHint('p1', [5, 5]);
  const amounts = keeper.buildReport({ secondsRemaining: 0 }).lines.map((line) => line.amount);
  assert.deepEqual(amounts, [-5, -5, -5]);
});

test('time bonus counts only full blocks of seconds left', () => {
  const keeper = createScoreKeeper(settings);
  const report = keeper.buildReport({ secondsRemaining: 125 }); // 12 full blocks of 10 s
  assert.deepEqual(report.lines, [{ type: 'time-bonus', amount: 12, secondsRemaining: 125 }]);
  assert.equal(report.totals['time-bonus'], 12);
});

test('less than one block of time left gives no time bonus line', () => {
  const report = createScoreKeeper(settings).buildReport({ secondsRemaining: 9 });
  assert.deepEqual(report.lines, []);
});

test('overrun costs per started minute', () => {
  const at = (secondsRemaining) => createScoreKeeper(settings).buildReport({ secondsRemaining });
  assert.equal(at(-1).lines[0].minutesOver, 1);
  assert.equal(at(-10).score, -20);
  assert.equal(at(-60).score, -20);
  assert.equal(at(-61).score, -40);
  assert.equal(at(-3600).score, -1200); // an hour over costs a lot
  assert.deepEqual(at(-90).lines, [{ type: 'overrun-penalty', amount: -40, minutesOver: 2 }]);
});

test('no time bonus and an overrun penalty never appear together', () => {
  const types = (seconds) => createScoreKeeper(settings).buildReport({ secondsRemaining: seconds }).lines.map((l) => l.type);
  assert.deepEqual(types(100), ['time-bonus']);
  assert.deepEqual(types(-100), ['overrun-penalty']);
});

test('the score can go below zero and the totals add up to it', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordPuzzleSolved('p1'); // +100
  for (let i = 0; i < 3; i += 1) keeper.recordHint('p1'); // -85
  const report = keeper.buildReport({ secondsRemaining: -600 }); // 10 min over: -200
  assert.equal(report.score, -185);
  assert.equal(Object.values(report.totals).reduce((a, b) => a + b, 0), report.score);
});

test('building the report twice gives the same answer and does not add lines', () => {
  const keeper = createScoreKeeper(settings);
  keeper.recordPuzzleSolved('p1');
  const first = keeper.buildReport({ secondsRemaining: 30 });
  const second = keeper.buildReport({ secondsRemaining: 30 });
  assert.deepEqual(first, second);
});
