import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLog, playScene } from '../src/puzzles/scene.js';
import { puzzleRegistry } from '../src/puzzles/registry.js';
import { validate } from '../src/validation/validator.js';

const question = {
  id: 'q-scene',
  type: 'scene',
  prompt: 'Escape',
  hints: ['secret hint'],
  journal: 'secret note',
  walkthrough: ['t:sign', 't:chest', 'u:door+key', 'l:door-lock=b,a'],
  scene: {
    background: { path: 'x.mp4' },
    objects: [
      { id: 'sign', x: 10, y: 10, icon: '🪧', text: 'sign' },
      { id: 'chest', x: 50, y: 50, icon: '📦', text: 'chest' },
      { id: 'door', x: 80, y: 50, icon: '🚪', text: 'door' },
      { id: 'lamp', x: 20, y: 80, icon: '💡', text: 'lamp', hidden: true },
    ],
    items: [{ id: 'key', icon: '🗝️', text: 'key' }],
    locks: [{ id: 'door-lock', object: 'door', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], solution: ['b', 'a'], wrong: 'nope' }],
    rules: [
      { on: 'tap', object: 'sign', once: true, set: ['read'], note: 'a note', say: 'the key is in the chest' },
      { on: 'tap', object: 'chest', requires: ['read'], once: true, give: ['key'], show: ['lamp'], say: 'found a key' },
      { on: 'tap', object: 'chest', say: 'just a chest' },
      { on: 'use', object: 'door', item: 'key', take: ['key'], open: ['door-lock'], say: 'click' },
      { on: 'lock', lock: 'door-lock', set: ['out'], say: 'free!' },
    ],
    goal: 'out',
    nothing: 'nothing',
    nothingHappens: 'no use',
  },
};

const play = (log) => playScene(question, parseLog(log));

test('the example scene is a valid question-bank entry and is solvable', () => {
  assert.deepEqual(validate('questions', { questions: [question] }).errors, []);
  assert.equal(puzzleRegistry.problem(question), null);
});

test('scene: the walkthrough solves it, and only a full solution does', () => {
  assert.equal(puzzleRegistry.check(question, question.walkthrough.join(';')), true);
  for (const wrong of ['', 't:sign', 't:chest;t:sign', 't:sign;t:chest;u:door+key;l:door-lock=a,b', undefined, 5]) {
    assert.equal(puzzleRegistry.check(question, wrong), false, String(wrong));
  }
});

test('scene: a rule only fires when its flags are set, and a once-rule fires once', () => {
  assert.deepEqual(play('t:chest').view.items, []);
  assert.equal(play('t:chest').view.say, 'just a chest');
  const afterSign = play('t:sign;t:chest');
  assert.deepEqual(afterSign.view.items, ['key']);
  assert.ok(afterSign.view.objects.includes('lamp'));
  assert.equal(play('t:sign;t:chest;t:chest').view.say, 'just a chest');
  assert.deepEqual(play('t:sign;t:sign').view.notes, ['a note']);
});

test('scene: hidden objects, missing items and closed locks cannot be used', () => {
  assert.notEqual(play('t:lamp').refused, null);
  assert.notEqual(play('u:door+key').refused, null);
  assert.notEqual(play('l:door-lock=b,a').refused, null);
  assert.equal(play('t:sign;t:chest;u:door+key').view.openLocks[0], 'door-lock');
});

test('scene: a wrong combination says so and keeps the lock open', () => {
  const result = play('t:sign;t:chest;u:door+key;l:door-lock=a,b');
  assert.equal(result.view.say, 'nope');
  assert.deepEqual(result.view.openLocks, ['door-lock']);
  assert.equal(result.solved, false);
});

test('scene: badly formed logs are refused', () => {
  for (const bad of ['x', 't:', 't:Sign', 'u:door', 'l:door-lock=', 't:a;;t:b', 3, null]) {
    assert.equal(parseLog(bad), null, String(bad));
  }
  assert.equal(parseLog('t:' + 'a;t:a'.repeat(500)), null);
  assert.equal(puzzleRegistry.act(question, 'nonsense').ok, false);
});

test('scene: act() returns the view; the public question hides rules, solutions and the walkthrough', () => {
  assert.equal(puzzleRegistry.act(question, 't:sign').view.say, 'the key is in the chest');
  const shown = JSON.stringify(puzzleRegistry.toPublic(question));
  for (const secret of ['solution', 'walkthrough', 'rules', 'secret', 'the key is in the chest', 'found a key']) {
    assert.equal(shown.includes(secret), false, secret);
  }
  assert.equal(puzzleRegistry.toPublic(question).scene.locks[0].length, 2);
});

test('scene: problem() catches typos and unsolvable scenes', () => {
  const clone = () => structuredClone(question);
  const broken = clone();
  broken.scene.rules[1].give = ['kee'];
  assert.match(puzzleRegistry.problem(broken), /unknown item/);
  const unsolvable = clone();
  unsolvable.walkthrough = ['t:sign'];
  assert.match(puzzleRegistry.problem(unsolvable), /does not reach the goal/);
  const cheating = clone();
  cheating.walkthrough = ['t:lamp'];
  assert.match(puzzleRegistry.problem(cheating), /breaks a rule/);
  const badSolution = clone();
  badSolution.scene.locks[0].solution = ['z'];
  assert.match(puzzleRegistry.problem(badSolution), /not among its options/);
});

// A scene that uses the newer pieces: a lamp board, a code digit, and lights going out.
const boardScene = () => {
  const copy = structuredClone(question);
  copy.scene.objects.push({ id: 'panel', x: 40, y: 40, icon: '🔌', text: 'panel' });
  // Pressing the middle lamp (cell 4) lights all nine.
  copy.scene.locks.push({ id: 'board', object: 'panel', kind: 'lights', grid: ['101', '000', '101'], wrong: 'not yet' });
  copy.scene.rules.splice(4, 1,
    { on: 'lock', lock: 'door-lock', set: ['tunnel'], open: ['board'], say: 'dark!' },
    { on: 'lock', lock: 'board', set: ['out'], say: 'free!' });
  copy.scene.dark = 'tunnel';
  copy.scene.reward = '7';
  copy.walkthrough = [...question.walkthrough, 'l:board=4'];
  return copy;
};
const toDoor = 't:sign;t:chest;u:door+key;l:door-lock=b,a';

test('scene: a lamp board opens for any presses that light every lamp, and keeps no solution', () => {
  const board = boardScene();
  assert.deepEqual(validate('questions', { questions: [board] }).errors, []);
  assert.equal(puzzleRegistry.problem(board), null);
  assert.equal(puzzleRegistry.check(board, `${toDoor};l:board=4`), true);
  // Pressing a lamp twice undoes it, so these presses also light all nine.
  assert.equal(puzzleRegistry.check(board, `${toDoor};l:board=0,4,0`), true);
  const wrong = playScene(board, parseLog(`${toDoor};l:board=0`));
  assert.equal(wrong.view.say, 'not yet');
  assert.equal(wrong.solved, false);
  assert.equal(puzzleRegistry.check(board, `${toDoor};l:board=99`), false);
  const shown = puzzleRegistry.toPublic(board).scene.locks.find((lock) => lock.id === 'board');
  assert.deepEqual(shown.grid, ['101', '000', '101']);
  assert.equal(shown.kind, 'lights');
});

test('scene: a broken lamp board is caught when the game loads', () => {
  const board = boardScene();
  board.scene.locks[1].grid = ['10', '101'];
  assert.match(puzzleRegistry.problem(board), /lock "board"/);
});

test('scene: the code digit reaches the browser only after the win; solved locks are counted', () => {
  const board = boardScene();
  const halfway = playScene(board, parseLog(toDoor)).view;
  assert.equal(halfway.reward, undefined);
  assert.equal(halfway.solvedLocks, 1);
  assert.equal(JSON.stringify(puzzleRegistry.toPublic(board)).includes('"7"'), false);
  const won = playScene(board, parseLog(`${toDoor};l:board=4`)).view;
  assert.equal(won.reward, '7');
  assert.equal(won.solvedLocks, 2);
  assert.equal(won.solved, true);
});

test('scene: the lights go out only once the dark flag is set', () => {
  const board = boardScene();
  assert.equal(playScene(board, parseLog('t:sign')).view.dark, false);
  assert.equal(playScene(board, parseLog(toDoor)).view.dark, true);
  assert.equal(playScene(question, parseLog(toDoor)).view.dark, false);
});

/** The door lock drawn as rings, switches or a torn note, with what each needs. */
const drawnAs = (display, face) => {
  const copy = structuredClone(question);
  Object.assign(copy.scene.locks[0], { display, face });
  return copy;
};
const track = {
  station: { x: 50, y: 55, icon: '🏠' },
  lead: 'M50 55 L50 40',
  switches: [
    { x: 50, y: 40, left: { path: 'M50 40 L30 20', next: 1 }, right: { path: 'M50 40 L70 20' } },
    { x: 30, y: 20, left: { path: 'M30 20 L10 10' }, right: { path: 'M30 20 L50 10' } },
  ],
};

test('scene: rings, switches and torn notes check their drawing against the lock', () => {
  const rings = drawnAs('rings', { ring: { inner: ['☀', 'x'], windows: [{ at: 'a', mark: '★' }] } });
  assert.equal(puzzleRegistry.problem(rings), null);
  assert.deepEqual(validate('questions', { questions: [rings] }).errors, []);
  assert.match(puzzleRegistry.problem(drawnAs('rings', {})), /needs face.ring/);
  assert.match(puzzleRegistry.problem(drawnAs('rings', { ring: { inner: ['☀'], windows: [{ at: 'a', mark: '★' }] } })), /one mark for every outer position/);
  assert.match(puzzleRegistry.problem(drawnAs('rings', { ring: { inner: ['☀', 'x'], windows: [{ at: 'z', mark: '★' }] } })), /unknown position/);

  const switches = drawnAs('switches', { track });
  assert.equal(puzzleRegistry.problem(switches), null);
  assert.deepEqual(validate('questions', { questions: [switches] }).errors, []);
  assert.match(puzzleRegistry.problem(drawnAs('switches', {})), /needs face.track/);
  assert.match(puzzleRegistry.problem(drawnAs('switches', { track: { ...track, switches: [track.switches[1]] } })), /one switch for every slot/);
  const lost = structuredClone(track);
  lost.switches[0].left.next = 5;
  assert.match(puzzleRegistry.problem(drawnAs('switches', { track: lost })), /unknown switch/);

  const torn = drawnAs('torn', { edges: { a: { start: 'straight', end: 'zigzag' }, b: { start: 'zigzag', end: 'straight' } } });
  assert.equal(puzzleRegistry.problem(torn), null);
  assert.match(puzzleRegistry.problem(drawnAs('torn', { edges: { a: { start: 'straight', end: 'zigzag' } } })), /needs its edges/);
});

test('scene: the browser gets the drawing of a lock but never its solution', () => {
  const shown = puzzleRegistry.toPublic(drawnAs('switches', { track })).scene.locks[0];
  assert.deepEqual(shown.face.track, track);
  assert.equal(shown.display, 'switches');
  assert.equal(shown.length, 2);
  assert.equal('solution' in shown, false);
});

test('scene: a note can be written on a scroll, on the picture and in the notebook', () => {
  const scroll = structuredClone(question);
  Object.assign(scroll.scene.rules[0], { reveal: true, paper: 'scroll' });
  assert.deepEqual(validate('questions', { questions: [scroll] }).errors, []);
  const read = playScene(scroll, parseLog('t:sign')).view;
  assert.equal(read.revealPaper, 'scroll');
  assert.deepEqual(read.papers, ['scroll']);
  // the next action closes the scroll on the picture; the notebook line keeps its paper
  const later = playScene(scroll, parseLog('t:sign;t:chest')).view;
  assert.equal(later.revealPaper, '');
  assert.deepEqual(later.papers, ['scroll']);
  assert.deepEqual(playScene(question, parseLog('t:sign')).view.papers, ['']);
});

test('scene: a rule can leave a name tag on its object and show its note as a found inscription', () => {
  const tagged = structuredClone(question);
  tagged.scene.rules[0] = { ...tagged.scene.rules[0], reveal: true };
  tagged.scene.rules[1].label = 'Chest 1';
  const result = playScene(tagged, parseLog('t:sign;t:chest'));
  assert.equal(result.view.labels.chest, 'Chest 1');
  assert.equal(playScene(tagged, parseLog('t:sign')).view.reveal, 'a note');
  // only the latest action's inscription is shown
  assert.equal(playScene(tagged, parseLog('t:sign;t:chest')).view.reveal, '');
});
