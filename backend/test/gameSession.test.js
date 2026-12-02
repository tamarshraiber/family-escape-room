import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameSession, PHASES } from '../src/engine/gameSession.js';
import { createSessionManager } from '../src/engine/sessionManager.js';
import { sample } from './helpers.js';

const players = [
  { id: 'dana', role: 'adult' },
  { id: 'noa', role: 'child' },
  { id: 'omer', role: 'child' },
];

const choice = (id, hints) => ({
  id,
  type: 'multiple-choice',
  prompt: `Question ${id}`,
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
  correctOptionId: 'a',
  ...(hints ? { hints } : {}),
});

const stops = () => [
  { id: 'ride-one', puzzles: [{ question: choice('q1', ['h1', 'h2']) }, { question: choice('q2'), childTurn: true }] },
  { id: 'ride-two', puzzles: [] },
  { id: 'control-room', puzzles: [{ question: choice('q3') }] },
];

function makeSession(overrides = {}) {
  let time = 0;
  const session = createGameSession({
    id: 's1',
    stops: stops(),
    players,
    hintPolicy: { mode: 'on-request', maxHints: 5 },
    durationSeconds: 600,
    config: sample.config,
    now: () => time,
    random: () => 0,
    ...overrides,
  });
  return { session, advanceSeconds: (s) => { time += s * 1000; } };
}

/** Plays the whole sample plan with correct answers. */
function playThrough(session) {
  session.start();
  session.advance(); // intro
  session.advance(); // ride-one arrival
  session.submitAnswer('a'); // q1
  session.submitAnswer('a'); // q2
  session.advance(); // ride-one departure
  session.advance(); // ride-two arrival (no puzzles)
  session.advance(); // ride-two departure
  session.advance(); // control-room arrival
  session.submitAnswer('a'); // q3
  session.advance(); // control-room departure
  session.advance(); // ending
}

test('walks through every phase in order and finishes', () => {
  const { session } = makeSession();
  const phases = [];
  session.subscribe((event) => event.type === 'phase' && phases.push(event.phase));
  playThrough(session);
  assert.deepEqual(phases, [
    'intro', 'arrival', 'puzzle', 'puzzle', 'departure',
    'arrival', 'departure', 'arrival', 'puzzle', 'departure', 'ending', 'finished',
  ]);
  assert.equal(session.getPublicState().phase, PHASES.FINISHED);
});

test('the state tells the screen the hint policy and keeps the intro and ending out of any stop', () => {
  const { session } = makeSession();
  assert.deepEqual(session.getPublicState().hintPolicy, { mode: 'on-request', maxHints: 5 });
  session.start();
  assert.equal(session.getPublicState().stopId, undefined);
  assert.equal(typeof session.getPublicState().secondsRemaining, 'number');
});

test('a stop with no puzzles goes straight from arrival to departure', () => {
  const { session } = makeSession();
  assert.equal(session.getPublicState().phase, PHASES.LOBBY);
  session.start();
  session.advance();
  session.advance();
  session.submitAnswer('a');
  session.submitAnswer('a');
  session.advance();
  session.advance();
  assert.equal(session.getPublicState().phase, PHASES.DEPARTURE);
  assert.equal(session.getPublicState().stopId, 'ride-two');
});

test('actions in the wrong phase are errors', () => {
  const { session } = makeSession();
  assert.throws(() => session.advance(), /Cannot advance/);
  assert.throws(() => session.submitAnswer('a'), /Cannot answer/);
  session.start();
  assert.throws(() => session.start(), /Cannot start/);
  session.advance();
  session.advance(); // now on a puzzle
  assert.throws(() => session.advance(), /Cannot advance while the game is in "puzzle"/);
  assert.throws(() => session.getSummary(), /Cannot read the summary/);
});

test('a wrong answer stays on the puzzle and costs nothing', () => {
  const { session } = makeSession();
  session.start();
  session.advance();
  session.advance();
  assert.deepEqual(session.submitAnswer('b'), { correct: false });
  assert.equal(session.getPublicState().puzzle.id, 'q1');
  session.submitAnswer('a');
  session.submitAnswer('a');
  playThroughFromQ3(session);
  const { lines, totals } = session.getSummary().report;
  assert.equal(totals['puzzle-bonus'], 300);
  assert.equal(lines.length, 4); // three bonuses and the time bonus: the wrong answer added no line
});

test('the public state never contains answers or unrevealed hints', () => {
  const { session } = makeSession();
  session.start();
  session.advance();
  session.advance();
  const text = JSON.stringify(session.getPublicState());
  assert.ok(!text.includes('correctOptionId'));
  assert.ok(!text.includes('h1'));
  assert.deepEqual(session.getPublicState().puzzle.options, [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }]);
});

test('a hint is revealed, shown in the state and charged to the score', () => {
  const { session } = makeSession();
  session.start();
  session.advance();
  session.advance();
  assert.equal(session.requestHint().granted, true);
  assert.deepEqual(session.getPublicState().hints, [{ hintNumber: 1, text: 'h1' }]);
  assert.equal(session.getPublicState().hintsUsed, 1);
  session.submitAnswer('a');
  assert.deepEqual(session.getPublicState().hints, []); // new puzzle, fresh hints
  playThroughFromQ2(session);
  const report = session.getSummary().report;
  assert.equal(report.totals['hint-cost'], -10);
});

function playThroughFromQ2(session) {
  session.submitAnswer('a');
  session.advance(); session.advance(); session.advance(); session.advance();
  session.submitAnswer('a');
  session.advance(); session.advance();
}

test('automatic hints appear through tick() after the wait', () => {
  const { session, advanceSeconds } = makeSession({ hintPolicy: { mode: 'automatic', maxHints: 5 } });
  session.start();
  assert.equal(session.tick().granted, false); // not on a puzzle yet
  session.advance();
  session.advance();
  advanceSeconds(90);
  assert.equal(session.tick().hint.text, 'h1');
  assert.equal(session.getPublicState().hints.length, 1);
});

test('a child-turn puzzle draws a child, records the turn and names them in the state', () => {
  const { session } = makeSession();
  session.start();
  session.advance();
  session.advance();
  assert.equal(session.getPublicState().childId, undefined); // q1 is a group puzzle
  session.submitAnswer('a');
  assert.equal(session.getPublicState().childId, 'noa'); // random() = 0 picks the first child
  session.submitAnswer('a');
  playThroughFromQ3(session);
  const noa = session.getSummary().players.find((p) => p.id === 'noa');
  assert.equal(noa.turns, 1);
  assert.deepEqual(noa.turnPuzzleIds, ['q2']);
  assert.deepEqual(noa.unlockedPuzzleIds, ['q2']);
});

function playThroughFromQ3(session) {
  session.advance(); session.advance(); session.advance(); session.advance();
  session.submitAnswer('a');
  session.advance(); session.advance();
}

test('the summary has an itemized report with a time bonus when finished in time', () => {
  const { session } = makeSession();
  playThrough(session);
  const { report, players: summary } = session.getSummary();
  assert.equal(report.totals['puzzle-bonus'], 300);
  assert.equal(report.totals['time-bonus'], 60); // 600 s left, +1 per 10 s
  assert.equal(report.score, 360);
  assert.equal(summary.length, 3);
});

test('running over time costs points per started minute and the game still finishes', () => {
  const { session, advanceSeconds } = makeSession();
  session.start();
  advanceSeconds(600 + 90); // 90 s over = 2 started minutes
  session.advance();
  session.advance();
  session.submitAnswer('a');
  session.submitAnswer('a');
  playThroughFromQ3(session);
  const report = session.getSummary().report;
  assert.equal(report.totals['overrun-penalty'], -40);
  assert.equal(report.score, 300 - 40);
});

test('the report is frozen once the game finishes', () => {
  const { session, advanceSeconds } = makeSession();
  playThrough(session);
  const before = session.getSummary().report.score;
  advanceSeconds(10_000);
  assert.equal(session.getSummary().report.score, before);
});

test('a broken plan is rejected at creation', () => {
  const base = { id: 's', players, hintPolicy: { mode: 'off', maxHints: 0 }, durationSeconds: 60, config: sample.config };
  assert.throws(() => createGameSession({ ...base, stops: [] }), /at least one stop/);
  assert.throws(
    () => createGameSession({ ...base, stops: [{ id: 'a', puzzles: [{ question: choice('x') }, { question: choice('x') }] }] }),
    /used twice/,
  );
  assert.throws(
    () => createGameSession({ ...base, stops: [{ id: 'a', puzzles: [{ question: { id: 'x', type: 'nope' } }] }] }),
    /Unknown puzzle type/,
  );
});

test('child-turn puzzles are played as group puzzles when nobody is a child', () => {
  const { session } = makeSession({ players: [{ id: 'dana', role: 'adult' }] });
  session.start();
  session.advance();
  session.advance();
  session.submitAnswer('a'); // q1
  assert.equal(session.getPublicState().puzzle.id, 'q2'); // a child-turn puzzle in the plan
  assert.equal(session.getPublicState().childId, undefined);
  session.submitAnswer('a');
  assert.equal(session.getPublicState().phase, 'departure');
});

test('the session manager keeps games separate, each under its own id', () => {
  let n = 0;
  const manager = createSessionManager({ createId: () => `game-${(n += 1)}` });
  const options = { stops: stops(), players, hintPolicy: { mode: 'off', maxHints: 0 }, durationSeconds: 60, config: sample.config };
  const a = manager.create(options);
  const b = manager.create(options);
  a.start();
  assert.equal(manager.get('game-1'), a);
  assert.equal(manager.get('game-2'), b);
  assert.equal(b.getPublicState().phase, PHASES.LOBBY); // starting one game does not touch the other
  assert.equal(manager.count(), 2);
  manager.remove('game-1');
  assert.equal(manager.get('game-1'), undefined);
});

// ---- on-demand pieces: a child is called when the puzzle needs a piece ------------------

const withPieces = (id, hints) => ({
  ...choice(id, hints),
  pieces: { a: { label: 'A', piece: { type: 'digit', value: '7' } } },
});

const onDemandStops = () => [
  {
    id: 'ride-one',
    puzzles: [{
      question: withPieces('scene-1', ['h1', 'h2']),
      onDemand: true,
      keys: [{ pieceId: 'a', variants: [choice('kid-a-1'), choice('kid-a-2'), choice('kid-a-3'), choice('kid-a-4')] }],
    }],
  },
  { id: 'control-room', puzzles: [] },
];

function startOnDemand(overrides = {}) {
  const made = makeSession({ stops: onDemandStops(), ...overrides });
  made.session.start();
  made.session.advance(); // intro
  made.session.advance(); // arrival
  return made;
}

test('on demand: the group puzzle shows at once with its piece closed, and no child is asked yet', () => {
  const { session } = startOnDemand();
  const state = session.getPublicState();
  assert.equal(state.phase, PHASES.PUZZLE);
  assert.equal(state.keyTurn, undefined);
  assert.equal(state.childId, undefined);
  assert.deepEqual(state.puzzle.locks, [{ id: 'a', label: 'A' }]);
});

test('on demand: calling a child shows that child\'s question; a correct answer opens the piece and returns to the puzzle', () => {
  const { session } = startOnDemand();
  session.callChild('a');
  let state = session.getPublicState();
  assert.equal(state.keyTurn.pieceId, 'a');
  assert.ok(state.childId);
  assert.equal(session.submitAnswer('b').correct, false);
  assert.equal(session.getPublicState().keyTurn.pieceId, 'a');
  assert.equal(session.submitAnswer('a').correct, true);
  state = session.getPublicState();
  assert.equal(state.keyTurn, undefined);
  assert.equal(state.puzzle.id, 'scene-1');
  assert.deepEqual(state.puzzle.locks, [{ id: 'a', label: 'A', value: '7' }]);
});

test('on demand: hints already shown for the group puzzle survive a child\'s turn and are not charged twice', () => {
  const { session } = startOnDemand();
  session.requestHint();
  session.callChild('a');
  assert.deepEqual(session.getPublicState().hints, []);
  session.submitAnswer('a');
  const state = session.getPublicState();
  assert.deepEqual(state.hints.map((hint) => hint.text), ['h1']);
  assert.equal(session.requestHint().hint.hintNumber, 2);
});

test('on demand: only a closed piece of an on-demand puzzle can be called, once at a time', () => {
  const { session } = startOnDemand();
  assert.throws(() => session.callChild('zzz'), /not locked/);
  session.callChild('a');
  assert.throws(() => session.callChild('a'), /already answering/);
  session.submitAnswer('a');
  assert.throws(() => session.callChild('a'), /not locked/);
});

test('on demand: with no children every piece is open from the start and nobody can be called', () => {
  const { session } = startOnDemand({ players: [{ id: 'dana', role: 'adult' }] });
  assert.deepEqual(session.getPublicState().puzzle.locks, [{ id: 'a', label: 'A', value: '7' }]);
  assert.throws(() => session.callChild('a'), /not locked/);
});

test('callChild is refused for a puzzle whose pieces open up front', () => {
  const { session } = makeSession();
  session.start();
  session.advance();
  session.advance();
  assert.throws(() => session.callChild('a'), /by itself/);
});
