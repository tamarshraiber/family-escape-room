import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCountdown } from '../src/engine/countdown.js';

function fakeClock(start = 1_000_000) {
  let time = start;
  return { now: () => time, advanceSeconds: (s) => { time += s * 1000; } };
}

test('counts down from the duration once started', () => {
  const clock = fakeClock();
  const countdown = createCountdown({ durationSeconds: 600, now: clock.now });
  countdown.start();
  assert.equal(countdown.secondsRemaining(), 600);
  clock.advanceSeconds(125);
  assert.equal(countdown.secondsRemaining(), 475);
  assert.equal(countdown.elapsedSeconds(), 125);
  assert.equal(countdown.isOverrun(), false);
});

test('goes negative after time is up instead of stopping', () => {
  const clock = fakeClock();
  const countdown = createCountdown({ durationSeconds: 60, now: clock.now });
  countdown.start();
  clock.advanceSeconds(60);
  assert.equal(countdown.secondsRemaining(), 0);
  assert.equal(countdown.isOverrun(), false);
  clock.advanceSeconds(10);
  assert.equal(countdown.secondsRemaining(), -10);
  assert.equal(countdown.isOverrun(), true);
});

test('partial seconds are not counted as elapsed', () => {
  const clock = fakeClock();
  const countdown = createCountdown({ durationSeconds: 10, now: clock.now });
  countdown.start();
  clock.advanceSeconds(0.9);
  assert.equal(countdown.secondsRemaining(), 10);
});

test('reading or starting at the wrong moment is an error', () => {
  const countdown = createCountdown({ durationSeconds: 10 });
  assert.equal(countdown.isStarted(), false);
  assert.throws(() => countdown.secondsRemaining(), /not started/);
  countdown.start();
  assert.throws(() => countdown.start(), /already started/);
});

test('a duration of zero or less is rejected', () => {
  assert.throws(() => createCountdown({ durationSeconds: 0 }), /duration/);
  assert.throws(() => createCountdown({ durationSeconds: -5 }), /duration/);
});
