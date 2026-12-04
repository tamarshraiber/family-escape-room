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
    bad({ children: [{ name: 'Noa', age: 11 }] }, /Invalid setup/); // the children's puzzles are for ages 3-10
    bad({ children: [{ name: 'Noa', age: 2 }] }, /Invalid setup/);
    bad({ hintPolicy: { mode: 'sometimes', maxHints: 1 } }, /Invalid setup/);
    bad({ adults: 0 }, /Invalid setup/); // at least one adult
  });

  it('allows a game with no children at all', async () => {
    const service = await makeSampleService();
    const { players, state } = service.create({ ...sampleSetup, children: [] });
    assert.deepEqual(players.map((p) => p.role), ['adult', 'adult']);
    assert.equal(state.phase, 'lobby');
  });

  it('adds the story text, in the game language, to the state of each moment', async () => {
    const service = await makeSampleService();
    const { sessionId } = service.create(sampleSetup);
    const session = service.get(sessionId);
    assert.equal(service.stateOf(sessionId).scene, undefined); // lobby
    session.start();
    assert.equal(service.stateOf(sessionId).scene.text, 'story.intro'); // the sample locale has no such text: the key shows
    session.advance();
    const arrival = service.stateOf(sessionId);
    assert.equal(arrival.stopId, 'ride-one');
    assert.deepEqual(arrival.scene.media, [{ type: 'video', path: 'clips/one.mp4' }]);
    assert.deepEqual(arrival.backdrop, { type: 'video', path: 'clips/one.mp4' });
    assert.equal(arrival.stopTitle, 'ride.one');
  });

  it("uses the config's hint policy when the setup does not choose one", async () => {
    const service = await makeSampleService();
    const { hintPolicy, ...setup } = sampleSetup;
    const { state } = service.create(setup);
    assert.deepEqual(state.hintPolicy, { mode: 'on-request', maxHints: 5 });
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
