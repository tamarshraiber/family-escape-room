import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVariantIndex } from '../src/engine/childKeys.js';
import { createGameSession } from '../src/engine/gameSession.js';
import { sample } from './helpers.js';

const settings = sample.config.childKeys;

test('the age group follows the age bands', () => {
  const groups = [3, 4, 5, 6, 7, 8, 9, 12].map((age) => pickVariantIndex({ age, level: 'medium' }, 4, settings));
  assert.deepEqual(groups, [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('level moves one group and never leaves the range', () => {
  assert.equal(pickVariantIndex({ age: 7, level: 'easy' }, 4, settings), 1);
  assert.equal(pickVariantIndex({ age: 7, level: 'hard' }, 4, settings), 3);
  assert.equal(pickVariantIndex({ age: 3, level: 'easy' }, 4, settings), 0);
  assert.equal(pickVariantIndex({ age: 14, level: 'hard' }, 4, settings), 3);
  assert.equal(pickVariantIndex({ age: 14, level: 'hard' }, 1, settings), 0);
});

const input = (id, answer, extra = {}) => ({ id, type: 'input', prompt: id, acceptedAnswers: [answer], ...extra });

const mainQuestion = input('main', 'done', {
  pieces: {
    a: { label: 'A', piece: { type: 'word', value: 'apple' } },
    b: { label: 'B', piece: { type: 'digit', value: '7' } },
  },
  journal: 'solved main',
  hints: ['main hint'],
});

const stops = () => [
  {
    id: 'ride',
    puzzles: [{
      question: mainQuestion,
      keys: [
        { pieceId: 'a', variants: [input('a-young', 'apple'), input('a-old', 'apple')] },
        { pieceId: 'b', variants: [input('b-young', '7'), input('b-old', '7')] },
      ],
    }],
  },
];

function makeSession(players) {
  const session = createGameSession({
    id: 's1',
    stops: stops(),
    players,
    hintPolicy: { mode: 'on-request', maxHints: 5 },
    durationSeconds: 600,
    config: sample.config,
    random: () => 0,
    now: () => 0,
  });
  session.start();
  session.advance(); // intro
  session.advance(); // arrival
  return session;
}

const family = [
  { id: 'grown', role: 'adult' },
  { id: 'little', role: 'child', age: 3, level: 'medium' },
  { id: 'big', role: 'child', age: 10, level: 'medium' },
];

test('each locked piece is a child turn with a question for that child, and only then the group puzzle', () => {
  const session = makeSession(family);

  const first = session.getPublicState();
  assert.equal(first.keyTurn.pieceId, 'a');
  assert.equal(first.keyTurn.number, 1);
  assert.equal(first.keyTurn.count, 2);
  assert.equal(first.keyTurn.question.id, first.childId === 'little' ? 'a-young' : 'a-old');
  assert.deepEqual(first.puzzle.locks, [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]);

  assert.equal(session.submitAnswer('done').correct, false); // the group puzzle cannot be answered yet
  assert.equal(session.submitAnswer('apple').correct, true);

  const second = session.getPublicState();
  assert.equal(second.keyTurn.pieceId, 'b');
  assert.notEqual(second.childId, first.childId);
  assert.deepEqual(second.puzzle.locks, [{ id: 'a', label: 'A', value: 'apple' }, { id: 'b', label: 'B' }]);
  session.submitAnswer('7');

  const group = session.getPublicState();
  assert.equal(group.keyTurn, undefined);
  assert.equal(group.childId, undefined);
  assert.deepEqual(group.puzzle.locks.map((lock) => lock.value), ['apple', '7']);
  assert.deepEqual(group.journal, []);
});

test('only the group puzzle earns the puzzle bonus, and the children get their unlocks', () => {
  const session = makeSession(family);
  session.submitAnswer('apple');
  session.submitAnswer('7');
  session.submitAnswer('done');
  assert.deepEqual(session.getPublicState().journal, ['solved main']);
  session.advance(); // departure
  session.advance(); // ending
  const { report, players } = session.getSummary();
  assert.equal(report.lines.filter((line) => line.type === 'puzzle-bonus').length, 1);
  const children = players.filter((player) => player.role === 'child');
  assert.deepEqual(children.map((child) => child.turns), [1, 1]);
  assert.equal(children.flatMap((child) => child.unlockedPuzzleIds).length, 2);
});

test('hints belong to the group puzzle, not to the child question', () => {
  const session = makeSession(family);
  assert.equal(session.requestHint().granted, false);
  session.submitAnswer('apple');
  session.submitAnswer('7');
  assert.equal(session.requestHint().hint.text, 'main hint');
});

test('with no children every piece is open from the start', () => {
  const session = makeSession([{ id: 'grown', role: 'adult' }]);
  const state = session.getPublicState();
  assert.equal(state.keyTurn, undefined);
  assert.deepEqual(state.puzzle.locks.map((lock) => lock.value), ['apple', '7']);
  assert.equal(session.submitAnswer('done').correct, true);
});

test('a key for a piece the puzzle does not have is refused at creation', () => {
  const broken = stops();
  broken[0].puzzles[0].keys[0].pieceId = 'zz';
  assert.throws(
    () => createGameSession({ id: 's', stops: broken, players: family, hintPolicy: { mode: 'off', maxHints: 0 }, durationSeconds: 1, config: sample.config }),
    /no piece "zz"/,
  );
});
