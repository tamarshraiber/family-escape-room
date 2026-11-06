/**
 * Picks which child gets the next turn. Children only (adults are never in the
 * order), random so nobody can predict it, but fair: whoever has had fewer
 * turns is more likely to be picked, and nobody gets two turns in a row.
 */

/**
 * @typedef {object} TurnSettings
 * @property {number} baseWeight     Chance share every eligible child always has (> 0).
 * @property {number} fairnessBoost  Extra share per turn a child is behind the busiest child.
 */

/**
 * @param {{ childIds: string[], settings: TurnSettings, random?: () => number }} options
 *   `random` returns a number in [0, 1); it is a parameter so tests can fix the draw.
 */
export function createChildScheduler({ childIds, settings, random = Math.random }) {
  if (!Array.isArray(childIds) || childIds.length === 0) {
    throw new Error('The turn scheduler needs at least one child');
  }
  if (new Set(childIds).size !== childIds.length) {
    throw new Error('Child ids must be unique');
  }
  if (!(settings.baseWeight > 0) || !(settings.fairnessBoost >= 0)) {
    throw new Error('Turn settings need baseWeight > 0 and fairnessBoost >= 0');
  }

  /** @type {Map<string, number>} */
  const turns = new Map(childIds.map((id) => [id, 0]));
  /** @type {string | null} */
  let lastChildId = null;

  /** Everyone except the previous child, unless that child is the only one. */
  function eligibleIds() {
    if (childIds.length === 1) return childIds;
    return childIds.filter((id) => id !== lastChildId);
  }

  /** @param {string[]} ids */
  function weightsFor(ids) {
    const mostTurns = Math.max(...turns.values());
    return ids.map((id) => settings.baseWeight + settings.fairnessBoost * (mostTurns - turns.get(id)));
  }

  return {
    /** Draws the next child and records the turn. @returns {string} the child's id */
    next() {
      const ids = eligibleIds();
      const weights = weightsFor(ids);
      const total = weights.reduce((sum, weight) => sum + weight, 0);

      let point = random() * total;
      let chosen = ids[ids.length - 1]; // fallback guards against rounding at the very top of the range
      for (let i = 0; i < ids.length; i += 1) {
        point -= weights[i];
        if (point < 0) {
          chosen = ids[i];
          break;
        }
      }

      turns.set(chosen, turns.get(chosen) + 1);
      lastChildId = chosen;
      return chosen;
    },

    /** Turns taken so far per child, for the per-player stats. @returns {Record<string, number>} */
    turnCounts: () => Object.fromEntries(turns),
  };
}
