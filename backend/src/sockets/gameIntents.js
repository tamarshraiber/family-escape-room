/**
 * What a screen may ask the server to do. Each intent is checked at this
 * boundary and answered with { ok: true, ... } or { ok: false, error, message }.
 * Nothing here knows about sockets, so it can be tested directly; the socket
 * wiring is in registerSockets.js.
 */

import { validate } from '../validation/validator.js';

export const ERRORS = Object.freeze({
  INVALID: 'invalid-request',
  UNKNOWN_SESSION: 'unknown-session',
  NOT_ALLOWED: 'not-allowed',
});

const fail = (error, message) => ({ ok: false, error, message });

/** @param {ReturnType<import('../sessions/sessionService.js').createSessionService>} service */
export function createGameIntents(service) {
  /** Runs one engine action, turning an engine refusal (wrong phase, unknown player) into a failed result. */
  function run(sessionId, action) {
    const session = service.get(sessionId);
    if (!session) return fail(ERRORS.UNKNOWN_SESSION, `Unknown session "${sessionId}"`);
    try {
      const extra = action(session) ?? {};
      return { ok: true, ...extra, state: service.stateOf(sessionId) };
    } catch (error) {
      return fail(ERRORS.NOT_ALLOWED, error.message);
    }
  }

  return {
    /** A screen wants to follow a game. */
    join(payload) {
      const { valid, errors } = validate('join-intent', payload);
      if (!valid) return fail(ERRORS.INVALID, errors.join('; '));
      return run(payload.sessionId, () => ({ sessionId: payload.sessionId }));
    },

    start: (sessionId) => run(sessionId, (session) => session.start()),

    advance: (sessionId) => run(sessionId, (session) => session.advance()),

    answer(sessionId, payload) {
      const { valid, errors } = validate('answer-intent', payload);
      if (!valid) return fail(ERRORS.INVALID, errors.join('; '));
      return run(sessionId, (session) => session.submitAnswer(payload.answer));
    },

    scene(sessionId, payload) {
      const { valid, errors } = validate('answer-intent', { answer: payload?.log });
      if (!valid) return fail(ERRORS.INVALID, errors.join('; '));
      return run(sessionId, (session) => session.sceneAct(payload.log));
    },

    callChild(sessionId, payload) {
      const { valid, errors } = validate('call-intent', payload);
      if (!valid) return fail(ERRORS.INVALID, errors.join('; '));
      return run(sessionId, (session) => session.callChild(payload.pieceId));
    },

    hint: (sessionId) => run(sessionId, (session) => session.requestHint()),

    /** A solved stop, tapped on the park map. Changes nothing in the game. */
    review(sessionId, payload) {
      const { valid, errors } = validate('review-intent', payload);
      if (!valid) return fail(ERRORS.INVALID, errors.join('; '));
      if (!service.get(sessionId)) return fail(ERRORS.UNKNOWN_SESSION, `Unknown session "${sessionId}"`);
      try {
        return { ok: true, review: service.review(sessionId, payload.stopId) };
      } catch (error) {
        return fail(ERRORS.NOT_ALLOWED, error.message);
      }
    },
  };
}
