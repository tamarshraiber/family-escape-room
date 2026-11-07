/**
 * The "riders' wait" countdown. It never stops the game: when time runs out the
 * remaining seconds simply go negative, which the score keeper turns into the
 * overrun penalty. The clock is a parameter so tests can control time and so
 * there is no timer running inside the engine.
 */

const MS_PER_SECOND = 1000;

/**
 * @param {{ durationSeconds: number, now?: () => number }} options
 *   `now` returns the current time in milliseconds.
 */
export function createCountdown({ durationSeconds, now = Date.now }) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error('The countdown needs a duration above 0 seconds');
  }
  /** @type {number | null} */
  let startedAt = null;

  function requireStarted() {
    if (startedAt === null) throw new Error('The countdown has not started');
  }

  return {
    start() {
      if (startedAt !== null) throw new Error('The countdown already started');
      startedAt = now();
    },

    isStarted: () => startedAt !== null,

    /** Whole seconds since the start. */
    elapsedSeconds() {
      requireStarted();
      return Math.floor((now() - startedAt) / MS_PER_SECOND);
    },

    /** Whole seconds left; negative once the time is over. */
    secondsRemaining() {
      requireStarted();
      return durationSeconds - Math.floor((now() - startedAt) / MS_PER_SECOND);
    },

    isOverrun() {
      requireStarted();
      return this.secondsRemaining() < 0;
    },
  };
}
