/**
 * Shared helper for puzzle plugins: the fields of a question that are safe to
 * show in the browser. Hints are left out on purpose: they are revealed one by
 * one by the engine's hint policy, and correct answers never leave the server.
 */

/** @typedef {{ id: string, type: string, prompt: string, level?: number }} PublicQuestionBase */

/**
 * @param {{ id: string, type: string, prompt: string, level?: number }} question
 * @returns {PublicQuestionBase}
 */
export function publicBase(question) {
  const base = { id: question.id, type: question.type, prompt: question.prompt };
  if (question.level !== undefined) base.level = question.level;
  return base;
}
