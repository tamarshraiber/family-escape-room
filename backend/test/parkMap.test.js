import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameSession } from '../src/engine/gameSession.js';
import { loadConfig } from '../src/config/loadConfig.js';
import { loadGamePack } from '../src/games/loadGamePack.js';
import { createSessionService } from '../src/sessions/sessionService.js';
import { sample } from './helpers.js';

// The park map: which stops are done, where the players are, and a solved stop shown again.

const scene = {
  id: 'q-scene',
  type: 'scene',
  prompt: 'Escape',
  journal: 'the door is open',
  walkthrough: ['t:sign', 'l:door-lock=b'],
  pieces: { a: { label: 'A word', piece: { kind: 'word', value: 'secret-word' } } },
  scene: {
    background: { path: 'x.mp4' },
    objects: [{ id: 'sign', x: 10, y: 10, icon: '🪧', text: 'sign' }, { id: 'door', x: 80, y: 50, icon: '🚪', text: 'door' }],
    items: [],
    locks: [{ id: 'door-lock', object: 'door', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], solution: ['b'], wrong: 'nope' }],
    rules: [
      { on: 'tap', object: 'sign', once: true, open: ['door-lock'], note: 'a note' },
      { on: 'lock', lock: 'door-lock', set: ['out'], say: 'free!' },
    ],
    goal: 'out',
    nothing: 'nothing',
    nothingHappens: 'no use',
  },
};

const choice = {
  id: 'q-choice',
  type: 'multiple-choice',
  prompt: 'Which?',
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
  correctOptionId: 'a',
};

function makeSession() {
  return createGameSession({
    id: 's1',
    stops: [{ id: 'ride-one', puzzles: [{ question: scene }] }, { id: 'control-room', puzzles: [{ question: choice }] }],
    players: [{ id: 'adult-1', role: 'adult' }],
    hintPolicy: { mode: 'off', maxHints: 0 },
    durationSeconds: 600,
    config: sample.config,
    now: () => 0,
  });
}

const statuses = (session) => session.getPublicState().stops.map((stop) => stop.status);

test('the map knows which stops are done, which is now and which are ahead', () => {
  const session = makeSession();
  assert.equal(session.getPublicState().stops, undefined, 'the lobby has no map');
  session.start();
  assert.deepEqual(statuses(session), ['ahead', 'ahead']); // the opening belongs to no stop
  session.advance();
  assert.deepEqual(statuses(session), ['now', 'ahead']);
  session.advance();
  session.submitAnswer(scene.walkthrough.join(';'));
  assert.deepEqual(statuses(session), ['done', 'ahead']); // watching the ride leave
  assert.deepEqual(session.getPublicState().stops[0].journal, ['the door is open']);
  session.advance();
  assert.deepEqual(statuses(session), ['done', 'now']);
});

test('a solved stop is shown again: the scene as it was won, every piece open, no answers', () => {
  const session = makeSession();
  session.start();
  session.advance();
  assert.throws(() => session.review('ride-one'), /not solved yet/);
  session.advance();
  session.submitAnswer(scene.walkthrough.join(';'));

  const review = session.review('ride-one');
  const [shown] = review.puzzles;
  assert.equal(shown.view.solved, true);
  assert.deepEqual(shown.view.notes, ['a note']);
  assert.deepEqual(shown.question.locks, [{ id: 'a', label: 'A word', value: 'secret-word' }]);
  assert.equal(shown.journal, 'the door is open');
  const sent = JSON.stringify(review);
  for (const secret of ['walkthrough', 'solution', 'rules', 't:sign']) assert.ok(!sent.includes(secret), `review leaks ${secret}`);

  assert.throws(() => session.review('control-room'), /not solved yet/);
  assert.throws(() => session.review('nowhere'), /Unknown stop/);
});

test('a puzzle that is not a scene is shown again without its answer', () => {
  const session = makeSession();
  session.start();
  session.advance();
  session.advance();
  session.submitAnswer(scene.walkthrough.join(';'));
  session.advance();
  session.advance();
  session.submitAnswer('a');
  const [shown] = session.review('control-room').puzzles;
  assert.equal(shown.view, undefined);
  assert.equal(shown.question.id, 'q-choice');
  assert.ok(!JSON.stringify(shown).includes('correctOptionId'));
});

test('the real game gives every stop a title and a place on the map', () => {
  const config = loadConfig();
  const pack = loadGamePack(config.gamesDir, 'bear-family');
  const service = createSessionService({ packs: { 'bear-family': pack }, config });
  const { sessionId } = service.create({ gameId: 'bear-family', language: 'he', minutes: pack.manifest.lengths[0].minutes, adults: 1, children: [] });
  service.get(sessionId).start();
  const { stops } = service.stateOf(sessionId);
  assert.equal(stops.length, pack.manifest.lengths[0].rides + 1);
  for (const stop of stops) {
    assert.ok(stop.title && !stop.title.includes('.'), `${stop.id} has no title`);
    assert.ok(stop.spot?.icon, `${stop.id} has no place on the map`);
  }
});
