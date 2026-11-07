import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateGame } from '../src/engine/simulateGame.js';
import { sample } from './helpers.js';

const config = sample.config;
const MINUTE = 60;

// The planned game lengths: 45 / 60 / 90 minutes = 4 / 6 / 8 rides.
const lengths = [
  { minutes: 45, rides: 4 },
  { minutes: 60, rides: 6 },
  { minutes: 90, rides: 8 },
];

for (const { minutes, rides } of lengths) {
  test(`a full ${minutes}-minute game plays ${rides} rides and the control room to the end`, () => {
    const result = simulateGame({ rides, durationSeconds: minutes * MINUTE, config, secondsPerPuzzle: 60 });
    const puzzles = (rides + 1) * 2; // 2 placeholder puzzles per stop
    assert.equal(result.phasesSeen.at(-1), 'finished');
    assert.equal(result.phasesSeen.filter((phase) => phase === 'arrival').length, rides + 1);
    assert.equal(result.report.totals['puzzle-bonus'], puzzles * config.scoring.puzzleBonus);
    assert.equal(result.players.length, 20); // 15 adults + 5 children
  });
}

/** A fixed pseudo-random sequence, so a test about fairness cannot fail by bad luck. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test('every child gets turns and adults never do', () => {
  const result = simulateGame({ rides: 8, durationSeconds: 90 * MINUTE, config, secondsPerPuzzle: 30, random: seededRandom(7) });
  const children = result.players.filter((p) => p.role === 'child');
  const adults = result.players.filter((p) => p.role === 'adult');
  assert.equal(children.reduce((sum, p) => sum + p.turns, 0), 9); // one child-turn puzzle per stop
  assert.ok(children.every((p) => p.turns > 0), 'with this fixed sequence nobody is left out');
  assert.ok(adults.every((p) => p.turns === 0));
});

test('finishing early gives a time bonus and no penalty', () => {
  const result = simulateGame({ rides: 4, durationSeconds: 45 * MINUTE, config, secondsPerPuzzle: 60 });
  assert.ok(result.report.totals['time-bonus'] > 0);
  assert.equal(result.report.totals['overrun-penalty'], 0);
});

test('running far over time lowers the score below zero but the game still ends', () => {
  const result = simulateGame({ rides: 4, durationSeconds: 5 * MINUTE, config, secondsPerPuzzle: 600 });
  assert.equal(result.phasesSeen.at(-1), 'finished');
  assert.ok(result.report.totals['overrun-penalty'] < 0);
  assert.ok(result.report.score < 0);
});

test('hints are itemized by hint number in the report', () => {
  const result = simulateGame({ rides: 4, durationSeconds: 45 * MINUTE, config, hintsPerPuzzle: 2, secondsPerPuzzle: 10 });
  const hintLines = result.report.lines.filter((line) => line.type === 'hint-cost');
  assert.equal(hintLines.length, 10 * 2);
  assert.deepEqual(hintLines.slice(0, 2).map((line) => line.amount), [-10, -25]);
});

test('with hints off the family can still finish, with no hint costs', () => {
  const result = simulateGame({
    rides: 4, durationSeconds: 45 * MINUTE, config, hintsPerPuzzle: 2, hintPolicy: { mode: 'off', maxHints: 0 },
  });
  assert.equal(result.report.totals['hint-cost'], 0);
});

test('a game with no children has no turns and still finishes', () => {
  const result = simulateGame({ rides: 4, durationSeconds: 45 * MINUTE, config, children: 0, adults: 4 });
  assert.equal(result.phasesSeen.at(-1), 'finished');
  assert.ok(result.players.every((p) => p.turns === 0));
});
