/**
 * Keeps all running games, each under its own id, so many families can play at
 * the same time and nothing is global. Sessions live in memory: a server restart
 * ends the running games (a decision in PROJECT_NOTES.md).
 */

import { randomUUID } from 'node:crypto';
import { createGameSession } from './gameSession.js';

/**
 * @param {{ createId?: () => string }} [options]  `createId` is a parameter so tests get predictable ids.
 */
export function createSessionManager({ createId = randomUUID } = {}) {
  /** @type {Map<string, ReturnType<typeof createGameSession>>} */
  const sessions = new Map();

  return {
    /** Starts a new game in the lobby. @param {Omit<Parameters<typeof createGameSession>[0], 'id'>} options */
    create(options) {
      const id = createId();
      if (sessions.has(id)) throw new Error(`Session id "${id}" already exists`);
      const session = createGameSession({ ...options, id });
      sessions.set(id, session);
      return session;
    },

    /** @returns {ReturnType<typeof createGameSession> | undefined} */
    get: (id) => sessions.get(id),

    remove: (id) => sessions.delete(id),

    ids: () => [...sessions.keys()],

    count: () => sessions.size,
  };
}
