/**
 * The live connection to the backend. Socket.IO's browser client is served by the
 * backend itself, so there is no extra dependency and no build step.
 */

import { BACKEND_URL } from '../config.js';

const ACK_TIMEOUT_MS = 5000;

// Keep in sync with EVENTS in backend/src/sockets/registerSockets.js.
export const EVENTS = Object.freeze({
  JOIN: 'session:join',
  START: 'game:start',
  ADVANCE: 'game:advance',
  ANSWER: 'game:answer',
  HINT: 'game:hint',
  SCENE: 'game:scene',
  CALL: 'game:call',
  REVIEW: 'game:review',
  STATE: 'game:state',
});

/** Opens the connection. @returns {Promise<import('socket.io-client').Socket>} */
export async function connectSocket() {
  const { io } = await import(`${BACKEND_URL}/socket.io/socket.io.esm.min.js`);
  return io(BACKEND_URL);
}

/**
 * Sends one event and waits for the server's answer ({ ok, ... }).
 * A missing answer (server gone) becomes a normal failed result, never a hang.
 * @returns {Promise<any>}
 */
export function send(socket, event, payload) {
  return new Promise((resolve) => {
    socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (error, result) => {
      resolve(error ? { ok: false, error: 'no-answer' } : result);
    });
  });
}
