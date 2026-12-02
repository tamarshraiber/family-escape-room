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
