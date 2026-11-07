import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadGamePack } from '../src/games/loadGamePack.js';
import { buildPlan } from '../src/games/buildPlan.js';
import { clone, makeTempDir, sample, writeJson, writeSampleGame } from './helpers.js';
import { validate } from '../src/validation/validator.js';

/** Returns a loader for a sample game whose plan.json is replaced by `plan` (if given). */
function packWith(plan) {
  const gamesDir = makeTempDir();
  const gameDir = writeSampleGame(gamesDir);
  if (plan) writeJson(join(gameDir, 'plan.json'), plan);
  return () => loadGamePack(gamesDir, 'test-game');
}

describe('game plan file', () => {
  it('is loaded with the pack', () => {
    assert.equal(packWith()().plan.stops.length, 2);
  });

  it('is optional: a game without one loads with plan = null', () => {
    const gamesDir = makeTempDir();
    writeSampleGame(gamesDir, 'test-game', { withPlan: false });
    assert.equal(loadGamePack(gamesDir, 'test-game').plan, null);
  });

  it('must list exactly the stops of the story', () => {
    const plan = clone(sample.plan);
    plan.stops.pop();
    assert.throws(packWith(plan), /exactly the stops of story\.json/);
  });

  it('must only use questions that exist in every language', () => {
    const plan = clone(sample.plan);
    plan.stops[0].puzzles[0].questionId = 'q-missing';
    assert.throws(packWith(plan), /question "q-missing"/);
  });

  it('breaking the schema is reported', () => {
    assert.equal(validate('plan', { stops: [{ id: 'a', puzzles: [{ questionId: 'x', childTurn: 'yes' }] }] }).valid, false);
  });
});

describe('buildPlan', () => {
  const pack = packWith()();

  it('resolves the questions for one language, with the child-turn flag', () => {
    const stops = buildPlan(pack, { language: 'en', rides: 1 });
    assert.deepEqual(stops.map((stop) => stop.id), ['ride-one', 'control-room']);
    assert.equal(stops[0].puzzles[0].question.id, 'q-choice');
    assert.equal(stops[0].puzzles[0].childTurn, false);
    assert.equal(stops[1].puzzles[0].childTurn, true);
  });

  it('refuses a game without a plan, an unknown language or a wrong number of rides', () => {
    assert.throws(() => buildPlan({ ...pack, plan: null }, { language: 'en', rides: 1 }), /no plan\.json/);
    assert.throws(() => buildPlan(pack, { language: 'fr', rides: 1 }), /language "fr"/);
    assert.throws(() => buildPlan(pack, { language: 'en', rides: 2 }), /cannot play 2/);
    assert.throws(() => buildPlan(pack, { language: 'en', rides: 0 }), /cannot play 0/);
  });
});
