import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChildScheduler } from '../src/engine/childScheduler.js';

const settings = { baseWeight: 1, fairnessBoost: 1 };
const ids = ['noa', 'ben', 'lia', 'tom', 'eli'];

/** A deterministic pseudo-random source (mulberry32), so tests do not flake. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('needs at least one child, unique ids and valid settings', () => {
  assert.throws(() => createChildScheduler({ childIds: [], settings }), /at least one child/);
  assert.throws(() => createChildScheduler({ childIds: ['a', 'a'], settings }), /unique/);
  assert.throws(() => createChildScheduler({ childIds: ['a'], settings: { baseWeight: 0, fairnessBoost: 1 } }), /baseWeight/);
  assert.throws(() => createChildScheduler({ childIds: ['a'], settings: { baseWeight: 1, fairnessBoost: -1 } }), /fairnessBoost/);
});

test('a single child gets every turn', () => {
  const scheduler = createChildScheduler({ childIds: ['noa'], settings });
  assert.deepEqual([scheduler.next(), scheduler.next(), scheduler.next()], ['noa', 'noa', 'noa']);
});

test('never the same child twice in a row (many random seeds)', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const scheduler = createChildScheduler({ childIds: ids, settings, random: seededRandom(seed) });
    let previous = null;
    for (let i = 0; i < 100; i += 1) {
      const current = scheduler.next();
      assert.notEqual(current, previous, `seed ${seed}, turn ${i}`);
      previous = current;
    }
  }
});

test('with two children the turns simply alternate', () => {
  const scheduler = createChildScheduler({ childIds: ['a', 'b'], settings, random: seededRandom(7) });
  const order = Array.from({ length: 6 }, () => scheduler.next());
  assert.ok(order.every((id, i) => i === 0 || id !== order[i - 1]));
});

test('the child furthest behind is more likely to be drawn', () => {
  const boosted = { baseWeight: 1, fairnessBoost: 4 };
  let draw = 0;
  let otherWins = 0;
  for (let i = 0; i < 1000; i += 1) {
    const scheduler = createChildScheduler({ childIds: ['ahead', 'behind', 'other'], settings: boosted, random: () => draw });
    // A draw of 0 always picks the first eligible child: ahead, behind, ahead.
    draw = 0;
    scheduler.next();
    scheduler.next();
    scheduler.next();
    // Now ahead has 2 turns, behind 1, other 0, and ahead may not go again.
    // Weights: behind = 1 + 4*(2-1) = 5, other = 1 + 4*(2-0) = 9, so other wins when draw >= 5/14.
    draw = i / 1000;
    if (scheduler.next() === 'other') otherWins += 1;
  }
  assert.ok(otherWins >= 635 && otherWins <= 650, `other won ${otherWins} of 1000`);
});

test('over many turns the counts stay close together', () => {
  const scheduler = createChildScheduler({ childIds: ids, settings, random: seededRandom(42) });
  for (let i = 0; i < 100; i += 1) scheduler.next();
  const counts = Object.values(scheduler.turnCounts());
  assert.equal(counts.reduce((a, b) => a + b, 0), 100);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 6, JSON.stringify(scheduler.turnCounts()));
});

test('fairnessBoost 0 is plain random: weights ignore turn counts', () => {
  const scheduler = createChildScheduler({
    childIds: ['a', 'b', 'c'],
    settings: { baseWeight: 1, fairnessBoost: 0 },
    random: seededRandom(3),
  });
  for (let i = 0; i < 300; i += 1) scheduler.next();
  const counts = Object.values(scheduler.turnCounts());
  assert.ok(counts.every((count) => count > 60), 'every child still plays');
});

test('the draw is unpredictable: different seeds give different orders', () => {
  const orderFor = (seed) => {
    const scheduler = createChildScheduler({ childIds: ids, settings, random: seededRandom(seed) });
    return Array.from({ length: 10 }, () => scheduler.next()).join(',');
  };
  assert.notEqual(orderFor(1), orderFor(2));
});

test('a weak draw (just under 1) still returns a valid child', () => {
  const scheduler = createChildScheduler({ childIds: ids, settings, random: () => 0.9999999 });
  assert.ok(ids.includes(scheduler.next()));
});
