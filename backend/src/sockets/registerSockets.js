/**
 * Connects Socket.IO to the game intents. Every screen joins a room named after
 * its session; whenever something changes, the new public state goes to the
 * whole room, so all screens of one game always show the same thing.
 */

import { ERRORS } from './gameIntents.js';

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

/**
 * @param {import('socket.io').Server} io
 * @param {ReturnType<import('./gameIntents.js').createGameIntents>} intents
 * @param {ReturnType<import('../sessions/sessionService.js').createSessionService>} service
 */
export function registerSockets(io, intents, service) {
  const pushState = (sessionId, state) => io.to(sessionId).emit(EVENTS.STATE, state);

  io.on('connection', (socket) => {
    /**
     * Wraps one event: runs the intent, answers the sender, and tells the room when it worked.
     * @param {string} event
     * @param {(sessionId: string, payload: any) => any} handler
     */
    function onIntent(event, handler) {
      socket.on(event, (payload, ack) => {
        const { sessionId } = socket.data;
        const result = sessionId
          ? handler(sessionId, payload)
          : { ok: false, error: ERRORS.NOT_ALLOWED, message: 'Join a session first' };
        if (result.ok) pushState(sessionId, result.state);
        if (typeof ack === 'function') ack(result);
      });
    }

    socket.on(EVENTS.JOIN, (payload, ack) => {
      const result = intents.join(payload);
      if (result.ok) {
        socket.data.sessionId = result.sessionId;
        socket.join(result.sessionId);
      }
      if (typeof ack === 'function') ack(result);
    });

    onIntent(EVENTS.START, (sessionId) => intents.start(sessionId));
    onIntent(EVENTS.ADVANCE, (sessionId) => intents.advance(sessionId));
    onIntent(EVENTS.ANSWER, (sessionId, payload) => intents.answer(sessionId, payload));
    onIntent(EVENTS.HINT, (sessionId) => intents.hint(sessionId));
    onIntent(EVENTS.CALL, (sessionId, payload) => intents.callChild(sessionId, payload));
    /**
     * Wraps one event that changes nothing for the other screens, so only the sender is answered.
     * @param {string} event
     * @param {(sessionId: string, payload: any) => any} handler
     */
    function onQuestion(event, handler) {
      socket.on(event, (payload, ack) => {
        const { sessionId } = socket.data;
        const result = sessionId ? handler(sessionId, payload) : { ok: false, error: ERRORS.NOT_ALLOWED, message: 'Join a session first' };
        if (typeof ack === 'function') ack(result);
      });
    }

    onQuestion(EVENTS.SCENE, (sessionId, payload) => intents.scene(sessionId, payload));
    onQuestion(EVENTS.REVIEW, (sessionId, payload) => intents.review(sessionId, payload));
  });

  return {
    /** Call once per tick: automatic hints may appear, and running games get a fresh countdown. */
    pushLiveStates() {
      for (const sessionId of service.tick()) pushState(sessionId, service.stateOf(sessionId));
    },
  };
}
