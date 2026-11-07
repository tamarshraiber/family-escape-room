import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerStats } from '../src/engine/playerStats.js';

const players = [
  { id: 'dana', role: 'adult' },
  { id: 'noa', role: 'child' },
  { id: 'omer', role: 'child' },
];

test('everyone starts at zero, children listed before adults', () => {
  const summary = createPlayerStats(players).summary();
  assert.deepEqual(summary.map((p) => p.id), ['noa', 'omer', 'dana']);
  assert.ok(summary.every((p) => p.turns === 0 && p.unlockedPuzzleIds.length === 0));
});

test('turns are counted per child with the puzzle they were for', () => {
  const stats = createPlayerStats(players);
  stats.recordTurn('noa', 'p1');
  stats.recordTurn('omer', 'p2');
  stats.recordTurn('noa', 'p3');
  const noa = stats.summary().find((p) => p.id === 'noa');
  assert.equal(noa.turns, 2);
  assert.deepEqual(noa.turnPuzzleIds, ['p1', 'p3']);
});

test('unlocks are recorded for children and adults', () => {
  const stats = createPlayerStats(players);
  stats.recordUnlock('dana', 'p1');
  stats.recordUnlock('noa', 'p2');
  const summary = stats.summary();
  assert.deepEqual(summary.find((p) => p.id === 'dana').unlockedPuzzleIds, ['p1']);
  assert.deepEqual(summary.find((p) => p.id === 'noa').unlockedPuzzleIds, ['p2']);
});

test('an adult can never have a turn', () => {
  assert.throws(() => createPlayerStats(players).recordTurn('dana', 'p1'), /adult/);
});

test('unknown players, duplicate ids and bad roles are rejected', () => {
  const stats = createPlayerStats(players);
  assert.throws(() => stats.recordTurn('ghost', 'p1'), /Unknown player/);
  assert.throws(() => stats.recordUnlock('ghost', 'p1'), /Unknown player/);
  assert.throws(() => createPlayerStats([...players, { id: 'noa', role: 'child' }]), /twice/);
  assert.throws(() => createPlayerStats([{ id: 'x', role: 'robot' }]), /unknown role/);
});

test('the summary is a copy: changing it does not change the stats', () => {
  const stats = createPlayerStats(players);
  stats.recordTurn('noa', 'p1');
  stats.summary()[0].turnPuzzleIds.push('hacked');
  assert.deepEqual(stats.summary()[0].turnPuzzleIds, ['p1']);
});
