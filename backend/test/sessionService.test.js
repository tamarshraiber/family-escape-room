import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SetupError } from '../src/sessions/sessionService.js';
import { clone, makeSampleService, sampleSetup } from './helpers.js';

describe('session service', () => {
  it('creates a lobby session with named children and anonymous adults', async () => {
    const service = await makeSampleService();
    const { sessionId, players, state } = service.create(sampleSetup);
    assert.deepEqual(players, [
      { id: 'child-1', role: 'child', name: 'Noa' },
      { id: 'child-2', role: 'child', name: 'Omer' },
      { id: 'adult-1', role: 'adult' },
      { id: 'adult-2', role: 'adult' },
    ]);
    assert.equal(state.phase, 'lobby');
    assert.equal(service.stateOf(sessionId).players.length, 4);
  });

  it('gives every game its own id and state', async () => {
    const service = await makeSampleService();
    const a = service.create(sampleSetup);
    const b = service.create(sampleSetup);
    assert.notEqual(a.sessionId, b.sessionId);
    service.get(a.sessionId).start();
    assert.equal(service.stateOf(b.sessionId).phase, 'lobby');
  });

  it('rejects bad setups with a SetupError', async () => {
    const service = await makeSampleService();
    const bad = (change, pattern) => {
      const setup = { ...clone(sampleSetup), ...change };
      assert.throws(() => service.create(setup), (error) => error instanceof SetupError && pattern.test(error.message));
    };
    bad({ gameId: 'nope' }, /Unknown game/);
    bad({ gameId: 'constructor' }, /Unknown game/);
    bad({ language: 'fr' }, /no language "fr"/);
    bad({ minutes: 7 }, /7-minute/);
    bad({ children: [{ name: '', age: 8, level: 'easy' }] }, /Invalid setup/);
    bad({ hintPolicy: { mode: 'sometimes', maxHints: 1 } }, /Invalid setup/);
    // The sample plan has a child-turn puzzle, so a game without children cannot be played.
    bad({ children: [] }, /no children/);
  });

  it('tick() reports only games in progress, and the countdown moves with the clock', async () => {
    let time = 0;
    const service = await makeSampleService({ now: () => time });
    const { sessionId } = service.create({ ...sampleSetup, hintPolicy: { mode: 'automatic', maxHints: 3 } });
    assert.deepEqual(service.tick(), []); // still in the lobby
    service.get(sessionId).start();
    assert.deepEqual(service.tick(), [sessionId]);
    time += 1000;
    assert.equal(service.stateOf(sessionId).secondsRemaining, 45 * 60 - 1);
  });
});
