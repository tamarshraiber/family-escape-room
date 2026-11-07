/**
 * Per-player statistics for the end-of-game summary: how many turns each child
 * took (and on which puzzles) and which puzzles each player helped unlock.
 * It only records facts; the scheduler decides turns and the score keeper
 * decides points. Players are registered up front so someone who did nothing
 * still appears in the summary with zeros.
 */

/**
 * @typedef {object} Player
 * @property {string} id
 * @property {'child' | 'adult'} role
 */

/**
 * @typedef {object} PlayerSummary
 * @property {string} id
 * @property {'child' | 'adult'} role
 * @property {number} turns
 * @property {string[]} turnPuzzleIds    Puzzles this child had a turn on, in order.
 * @property {string[]} unlockedPuzzleIds Puzzles this player's answer unlocked, in order.
 */

/** @param {Player[]} players */
export function createPlayerStats(players) {
  if (!Array.isArray(players)) throw new Error('Player stats need a list of players');
  /** @type {Map<string, PlayerSummary>} */
  const stats = new Map();
  for (const { id, role } of players) {
    if (role !== 'child' && role !== 'adult') throw new Error(`Player "${id}" has an unknown role "${role}"`);
    if (stats.has(id)) throw new Error(`Player id "${id}" is used twice`);
    stats.set(id, { id, role, turns: 0, turnPuzzleIds: [], unlockedPuzzleIds: [] });
  }

  /** @param {string} id */
  function get(id) {
    const entry = stats.get(id);
    if (!entry) throw new Error(`Unknown player "${id}"`);
    return entry;
  }

  return {
    /** A child was given a turn on a puzzle. Adults never have turns. */
    recordTurn(playerId, puzzleId) {
      const entry = get(playerId);
      if (entry.role !== 'child') throw new Error(`Player "${playerId}" is an adult and cannot have a turn`);
      entry.turns += 1;
      entry.turnPuzzleIds.push(puzzleId);
    },

    /** A player's answer solved a puzzle (a child's turn or an adult's answer). */
    recordUnlock(playerId, puzzleId) {
      get(playerId).unlockedPuzzleIds.push(puzzleId);
    },

    /** Copies of every player's numbers, children first then adults, each in the order registered. */
    summary() {
      const copy = (entry) => ({
        ...entry,
        turnPuzzleIds: [...entry.turnPuzzleIds],
        unlockedPuzzleIds: [...entry.unlockedPuzzleIds],
      });
      const all = [...stats.values()].map(copy);
      return [...all.filter((p) => p.role === 'child'), ...all.filter((p) => p.role === 'adult')];
    },
  };
}
